"""Read-only PoE 2 economy cache. No player data or arbitrary upstream URLs."""

import json
import time
import ssl
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Lock
from urllib.parse import quote, unquote
from urllib.request import Request, urlopen
from urllib.error import HTTPError

TLS = ssl.create_default_context()
if sys.platform == "darwin" and not TLS.get_ca_certs():
    TLS.load_verify_locations("/etc/ssl/cert.pem")

ORIGIN = "https://poe.ninja/poe2/api/economy/"
LEAGUES = (
    "Conquerors of Wraeclast",
    "HC Conquerors of Wraeclast",
    "Standard",
    "Hardcore",
)
TYPES = (
    "UniqueArmours",
    "UniqueAccessories",
    "UniqueWeapons",
    "UniqueJewels",
    "UniqueFlasks",
    "UniqueCharms",
    "Currency",
)
cache = {}
locks = {(league, kind): Lock() for league in LEAGUES for kind in TYPES}


def compact(data, kind):
    # Some leagues have no indexed listings and return only {"lines":[]}.
    if data["lines"] == []:
        return dict(primary=None, rates={}, lines=[])
    core = data["core"]
    names = {item["id"]: item["name"] for item in data.get("items", [])}
    lines = []
    for row in data["lines"]:
        if kind == "Currency":
            if row["id"] not in names:
                continue
            lines.append({"name": names[row["id"]], "value": row["primaryValue"]})
        elif row.get("listingCount", 0) > 0:
            lines.append(
                dict(
                    name=row["name"],
                    base=row.get("baseType", ""),
                    variant=row.get("variant"),
                    corrupted=bool(row.get("corrupted")),
                    value=row["primaryValue"],
                    listings=row["listingCount"],
                )
            )
    return dict(primary=core["primary"], rates=core.get("rates", {}), lines=lines)


def get_prices(path):
    parts = unquote(path).split("/")
    if len(parts) != 4 or parts[:2] != ["", "prices"]:
        return {}, 404
    key = league, kind = tuple(parts[2:])
    if key not in locks:
        return {}, 404
    with locks[key]:
        now = int(time.time())
        expiry, etag, last = cache.get(key, (0, None, None))
        if expiry <= now:
            route = "exchange/current" if kind == "Currency" else "stash/current/item"
            req = Request(
                ORIGIN + route + "/overview?league=" + quote(league) + "&type=" + kind,
                headers={
                    "User-Agent": "nepoe2/1 (https://github.com/darkClaw921/nepoe2)",
                    "Accept": "application/json",
                },
            )
            if etag:
                req.add_header("If-None-Match", etag)
            # Back off on outages. Never label a cached quote as freshly fetched.
            expiry = now + 300
            try:
                with urlopen(req, timeout=8, context=TLS) as response:
                    data = compact(json.loads(response.read(8_000_000)), kind)
                    last = dict(data, checked=now)
                    etag = response.headers.get("ETag")
                    expiry = now + 1800
            except HTTPError as exc:
                if exc.code == 304 and last:
                    last = dict(last, checked=now)
                    expiry = now + 1800
                exc.close()
            except (OSError, ValueError, TypeError, KeyError):
                pass
            cache[key] = expiry, etag, last
        if not last or now - last["checked"] > 7200:
            return {}, 503
        return last, 200


class PriceHandler(BaseHTTPRequestHandler):
    def do_GET(self):
        data, code = get_prices(self.path)
        payload = json.dumps(data, separators=(",", ":")).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(payload)))
        self.send_header(
            "Cache-Control", "public, max-age=300" if code == 200 else "no-store"
        )
        self.end_headers()
        self.wfile.write(payload)


if __name__ == "__main__":
    ThreadingHTTPServer(("127.0.0.1", 8723), PriceHandler).serve_forever()
