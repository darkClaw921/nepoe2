"""Local read-only trade monitor. Only the official search UI is opened."""

import json
import queue
import secrets
import threading
import time
from pathlib import Path
from urllib.parse import quote, urlsplit

READER = Path(__file__).with_name("trade_reader.js").read_text()
BASE = "https://www.pathofexile.com/trade2/search/poe2/"
LEAGUES = (
    "Standard",
    "Hardcore",
    "Conquerors of Wraeclast",
    "HC Conquerors of Wraeclast",
)


class Market:
    def __init__(self, setup=None):
        self.setup = setup
        self.lock = threading.Lock()
        self.commands = queue.Queue()
        self.views = {}
        self.worker = None
        self.version = 0
        self.last_seen = 0

    def call(self, route, data):
        with self.lock:
            self.last_seen = time.monotonic()
            if route == "state":
                if data.get("version") == self.version:
                    return {"version": self.version}
                return {"version": self.version, "sources": list(self.views.values())}
            sid = data.get("tab")
            if route == "start":
                league = data.get("league")
                query = data.get("query")
                if league not in LEAGUES or not isinstance(query, dict):
                    return {"error": "Проверьте лигу и параметры запроса."}
                url = (
                    BASE
                    + quote(league, safe="")
                    + "?q="
                    + quote(
                        json.dumps(query, ensure_ascii=False, separators=(",", ":")),
                        safe="",
                    )
                )
                if len(self.views) >= 5:
                    return {
                        "error": "Одновременно доступно пять поисков. Остановите один из них."
                    }
                sid = secrets.token_hex(8)
                self.views[sid] = dict(
                    tab=sid,
                    league=league,
                    status="loading",
                    items=[],
                    label=str(data.get("label", ""))[:80],
                )
                self.version += 1
                self.commands.put(("start", sid, url))
                if not self.worker or not self.worker.is_alive():
                    self.worker = threading.Thread(target=self.run, daemon=True)
                    self.worker.start()
                return {"tab": sid}
            if not isinstance(sid, str) or sid not in self.views:
                return {"error": "Поиск уже закрыт."}
            if route not in ("show", "stop", "live", "clear"):
                return {"error": "Неизвестная команда."}
            if route == "stop":
                del self.views[sid]
                self.version += 1
            self.commands.put((route, sid, data.get("id")))
            return {}

    def publish(self, sid, **update):
        with self.lock:
            v = self.views.get(sid)
            if v and any(v.get(k) != val for k, val in update.items()):
                v.update(update)
                self.version += 1

    def run(self):
        try:
            from playwright.sync_api import sync_playwright

            with sync_playwright() as pw:
                browser = pw.chromium.launch(
                    channel="chrome", headless=self.setup is not None
                )
                ctx = browser.new_context(no_viewport=True)
                if self.setup:
                    self.setup(ctx)
                try:
                    self.watch(ctx)
                finally:
                    browser.close()
        except Exception:
            with self.lock:
                for v in self.views.values():
                    v.update(status="failed", items=[])
                self.version += 1
                self.commands = queue.Queue()
                self.worker = None

    def watch(self, ctx):
        pages = {}
        history = {}
        cleared = {}
        auto = set()
        next_scan = 0
        while True:
            with self.lock:
                if time.monotonic() - self.last_seen > 900:
                    self.views.clear()
                    self.version += 1
                if not self.views and self.commands.empty():
                    self.worker = None
                    return
            try:
                cmd, sid, arg = self.commands.get(timeout=0.16)
                if cmd == "start":
                    p = ctx.new_page()
                    pages[sid] = p
                    history[sid] = {}
                    cleared[sid] = set()
                    auto.add(sid)
                    try:
                        p.goto(arg, wait_until="commit", timeout=15000)
                    except Exception:
                        self.publish(sid, status="error")
                elif cmd == "stop":
                    p = pages.pop(sid, None)
                    if p and not p.is_closed():
                        p.close()
                    history.pop(sid, None)
                    cleared.pop(sid, None)
                    auto.discard(sid)
                elif sid in pages:
                    p = pages[sid]
                    if cmd == "clear":
                        cleared[sid].update(history[sid])
                        history[sid].clear()
                        self.publish(sid, items=[])
                    elif cmd == "live":
                        auto.add(sid)
                    elif cmd == "show" and not p.is_closed():
                        p.bring_to_front()
                        if arg and not p.evaluate(READER, {"id": arg}).get("found"):
                            history[sid].pop(arg, None)
                            self.publish(sid, items=list(history[sid].values()))
            except queue.Empty:
                pass
            except Exception:
                self.publish(sid, status="error")
            if time.monotonic() < next_scan:
                continue
            next_scan = time.monotonic() + 0.85
            for sid, p in list(pages.items()):
                if p.is_closed():
                    pages.pop(sid)
                    with self.lock:
                        if self.views.pop(sid, None):
                            self.version += 1
                    continue
                if not p.url.startswith(
                    (BASE, "https://ru.pathofexile.com/trade2/search/poe2/")
                ):
                    self.publish(
                        sid,
                        status="error"
                        if p.url.startswith(("about:", "chrome-error:"))
                        else "login",
                        items=[],
                    )
                    continue
                try:
                    result = p.evaluate(READER, {"live": sid in auto})
                    status = result["status"]
                    if status in ("starting", "live"):
                        auto.discard(sid)
                    with self.lock:
                        view = self.views.get(sid)
                    if not view:
                        continue
                    if status in ("verify", "login", "rate"):
                        self.publish(sid, status=status, items=[])
                        continue
                    league = result.get("league") or view["league"]
                    search = result.get("search", "")
                    store = history[sid]
                    if view.get("search") != search or league != view["league"]:
                        store.clear()
                        cleared[sid].clear()
                    current = set()
                    for item in result.get("items", []):
                        key = item["id"]
                        current.add(key)
                        if key in cleared[sid]:
                            continue
                        if item.get("removed"):
                            store.pop(key, None)
                            continue
                        item["time"] = store.get(key, {}).get("time") or int(
                            time.time() * 1000
                        )
                        store[key] = item
                    cleared[sid].intersection_update(current)
                    while len(store) > 500:
                        store.pop(next(iter(store)))
                    self.publish(
                        sid,
                        status=status,
                        league=league,
                        search=search,
                        canStart=result.get("canStart", False),
                        items=list(store.values()),
                    )
                except Exception:
                    self.publish(sid, status="loading")


market = Market()
