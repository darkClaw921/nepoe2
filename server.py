"""Loopback-only PoE 2 planner. Public OAuth client, PKCE, no disk tokens."""

from market import market
from prices import get_prices
import base64
import hashlib
import json
import mimetypes
import os
from pathlib import Path
import secrets
import re
from threading import Lock
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, quote, urlencode, urlsplit
from urllib.request import Request, urlopen
from urllib.error import HTTPError

ROOT = Path(__file__).resolve().parent
PORT = 8722
HOSTS = {f"127.0.0.1:{PORT}", f"localhost:{PORT}"}
CLIENT = os.getenv("POE_CLIENT_ID", "")
UA = os.getenv("POE_USER_AGENT", "")
CALLBACK = f"http://127.0.0.1:{PORT}/callback"
SCOPE = "account:characters"
FILTER_SCOPE = "account:item_filter"
FILTER_API = "https://api.pathofexile.com/item-filter"
FILTER_LIMIT = 2_000_000
GGG = "https://www.pathofexile.com/oauth/"
API = "https://api.pathofexile.com/character/poe2"
sessions = {}
files = {
    f"/{p.name}": p for p in ROOT.iterdir() if p.suffix in (".js", ".html", ".css")
}
files.update(
    {
        "/assets/" + p.name: p
        for p in (ROOT / "assets").iterdir()
        if p.suffix in (".js", ".css", ".webp", ".png", ".txt")
    }
)
files.update(
    {
        "/assets/ocr/" + p.name: p
        for p in (ROOT / "assets" / "ocr").iterdir()
        if p.suffix in (".js", ".txt", ".gz")
    }
)
files["/"] = ROOT / "index.html"


def request_json(url, token=None, form=None, payload=None):
    headers = {"User-Agent": UA, "Accept": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    content = urlencode(form).encode() if form else None
    if payload is not None:
        headers["Content-Type"] = "application/json"
        content = json.dumps(payload, ensure_ascii=False).encode()
    req = Request(url, content, headers)
    with urlopen(req, timeout=15) as r:
        data = json.loads(r.read(8_000_000))
        if r.status == 202:
            data["_pending"] = True
        return data


def summary(c):
    return {k: c.get(k) for k in ("name", "level", "league", "class", "realm")}


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def send(self, data, code=200, mime="application/json"):
        if not isinstance(data, bytes):
            data = json.dumps(data).encode()
        self.send_response(code)
        self.send_header("Content-Type", mime)
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.headers.get("Host") not in HOSTS:
            return self.send({}, 403)
        path = urlsplit(self.path)
        if path.path.startswith("/prices/"):
            return self.send(*get_prices(path.path))
        if path.path in files:
            p = files[path.path]
            return self.send(
                p.read_bytes(),
                200,
                mimetypes.guess_type(p.name)[0] or "application/octet-stream",
            )
        if path.path == "/poe/status":
            return self.send({"enabled": bool(CLIENT and UA)})
        if path.path != "/callback" or not CLIENT:
            return self.send({}, 404)
        query = parse_qs(path.query)
        state = query.get("state", [""])[0]
        session = next(
            (
                s
                for s in list(sessions.values())
                if state and s.get("state") == state and s["until"] > time.time()
            ),
            None,
        )
        if not session or not session.pop("state", None):
            return self.send({}, 400)
        try:
            data = request_json(
                GGG + "token",
                form=dict(
                    client_id=CLIENT,
                    grant_type="authorization_code",
                    scope=session["scope"],
                    code=query["code"][0],
                    redirect_uri=CALLBACK,
                    code_verifier=session.pop("verifier"),
                ),
            )
            token = data["access_token"]
            if session["scope"] not in data.get("scope", session["scope"]).split():
                raise ValueError()
            if session["scope"] == FILTER_SCOPE:
                session["until"] = time.time() + min(
                    3600, int(data.get("expires_in", 3600))
                )
                session["token"] = token
                msg = "Доступ к фильтрам предоставлен. Вернитесь в планировщик."
            else:
                chars = request_json(API, token)["characters"]
                session.update(token=token, characters=[summary(c) for c in chars])
                msg = "Персонажи получены. Вернитесь в планировщик."
        except (KeyError, OSError, ValueError, TypeError):
            session["failed"] = True
            msg = "Вход не завершён. Вернитесь в планировщик и повторите попытку."
        self.send(
            ('<meta charset="utf-8"><p>' + msg + "</p>").encode(),
            200,
            "text/html; charset=utf-8",
        )

    def filters(self, session, data):
        def brief(item):
            return {
                "id": item["id"],
                "name": item["filter_name"],
                "public": bool(item.get("public")),
            }

        token = session["token"]
        if self.path == "/poe/filters/list":
            items = request_json(FILTER_API, token)["filters"]
            allowed = {
                f["id"]: brief(f)
                for f in items
                if f.get("realm") == "poe2" and f.get("type", "Normal") == "Normal"
            }
            session["filters"] = allowed
            return self.send({"filters": list(allowed.values())})
        if self.path != "/poe/filters/save":
            return self.send({}, 404)
        content = data.get("code")
        if (
            not isinstance(content, str)
            or not content.strip()
            or len(content.encode()) > FILTER_LIMIT
        ):
            return self.send({}, 400)
        target = data.get("id", "")
        if not isinstance(target, str):
            return self.send({}, 400)
        url = FILTER_API
        payload = {"filter": content}
        if target:
            known = session.get("filters", {}).get(target)
            if not known or not re.fullmatch(r"[a-zA-Z0-9_-]+", target):
                return self.send({}, 403)
            if data.get("confirm") != target or (
                known["public"] and data.get("public") is not True
            ):
                return self.send({}, 409)
            url += "/" + quote(target, safe="")
        else:
            name = data.get("name", "")
            if not isinstance(name, str) or not 1 <= len(name.strip()) <= 40:
                return self.send({}, 400)
            publish = data.get("public") is True
            if publish and data.get("confirm") != "publish":
                return self.send({}, 409)
            payload.update(
                filter_name=name.strip(), realm="poe2", type="Normal", public=publish
            )
        result = request_json(url + "?validate=true", token, payload=payload)
        item = result.get("filter")
        if not item:
            return (
                self.send({"pending": True}, 202)
                if result.get("_pending")
                else self.send({}, 502)
            )
        summary = brief(item)
        session.setdefault("filters", {})[summary["id"]] = summary
        return self.send(
            {
                "filter": summary,
                "pending": bool(result.get("_pending")),
                "valid": (item.get("validation") or {}).get("valid"),
            }
        )

    def do_POST(self):
        host = self.headers.get("Host")
        if (
            host not in HOSTS
            or self.headers.get("Origin") != "http://" + host
            or self.headers.get("Content-Type") != "application/json"
        ):
            return self.send({}, 403)
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if (
                not 0
                < size
                <= (
                    FILTER_LIMIT * 2 + 4096
                    if self.path == "/poe/filters/save"
                    else 4096
                )
            ):
                raise ValueError
            data = json.loads(self.rfile.read(size))
            if not isinstance(data, dict):
                raise ValueError
        except ValueError:
            return self.send({}, 400)
        if self.path.startswith("/market/"):
            return self.send(market.call(self.path[8:], data))
        if not CLIENT or not UA:
            return self.send({}, 503)
        now = time.time()
        for sid, s in list(sessions.items()):
            if s["until"] <= now:
                sessions.pop(sid, None)
        if self.path == "/poe/login":
            sid, verifier, state = [secrets.token_urlsafe(40) for _ in range(3)]
            challenge = (
                base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest())
                .decode()
                .rstrip("=")
            )
            scope = FILTER_SCOPE if data.get("purpose") == "filters" else SCOPE
            sessions[sid] = dict(
                verifier=verifier,
                state=state,
                until=now + 600,
                scope=scope,
                lock=Lock(),
            )
            url = (
                GGG
                + "authorize?"
                + urlencode(
                    dict(
                        client_id=CLIENT,
                        response_type="code",
                        redirect_uri=CALLBACK,
                        scope=scope,
                        state=state,
                        code_challenge=challenge,
                        code_challenge_method="S256",
                    )
                )
            )
            return self.send(dict(sid=sid, url=url))
        sid = str(data.get("sid", ""))
        session = sessions.get(sid)
        if not session or session.get("failed"):
            return self.send({}, 401)
        if self.path == "/poe/close":
            sessions.pop(sid, None)
            return self.send({})
        if self.path.startswith("/poe/filters/"):
            if session["scope"] != FILTER_SCOPE:
                return self.send({}, 403)
            if self.path == "/poe/filters/status":
                return self.send({"connected": bool(session.get("token"))})
            if not session.get("token"):
                return self.send({}, 401)
            if not session["lock"].acquire(blocking=False):
                return self.send({}, 409)
            try:
                return self.filters(session, data)
            except HTTPError as e:
                if e.code == 401:
                    sessions.pop(sid, None)
                return self.send(
                    {}, e.code if e.code in (400, 401, 403, 404, 409, 422, 429) else 502
                )
            except (KeyError, OSError, ValueError, TypeError, AttributeError):
                return self.send({}, 502)
            finally:
                session["lock"].release()
        if session["scope"] != SCOPE:
            return self.send({}, 403)
        if self.path == "/poe/list":
            return self.send(dict(characters=session.get("characters")))
        name = data.get("name")
        if (
            self.path != "/poe/import"
            or not name
            or not any(c["name"] == name for c in session.get("characters", []))
        ):
            return self.send({}, 400)
        try:
            char = request_json(API + "/" + quote(name, safe=""), session["token"])[
                "character"
            ]
            if not char:
                return self.send({}, 404)
            passive = char["passives"]
            result = summary(char)
            # Only equipped items and links needed by the builder. No inventory or stash.
            for key in ("equipment", "skills", "jewels"):
                if isinstance(char.get(key), list):
                    result[key] = char[key]
            result["passives"] = {
                k: passive.get(k)
                for k in ("hashes", "specialisations", "skill_overrides")
            }
            return self.send(result)
        except HTTPError as e:
            return self.send({}, e.code)
        except (KeyError, OSError, ValueError, TypeError):
            return self.send({}, 502)


if __name__ == "__main__":
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
