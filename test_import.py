"""Local integration test. No GGG account or external network needed."""

from pathlib import Path
import base64
import hashlib
import json
import threading
import zlib
from urllib.parse import urlsplit, parse_qs
from unittest.mock import patch
from playwright.sync_api import sync_playwright
import server


def run():
    http = server.ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
    host = "127.0.0.1:" + str(http.server_port)
    local = "http://" + host
    character = {
        "realm": "poe2",
        "class": "Infernalist",
        "name": "Тест",
        "level": 75,
        "league": "Standard",
        "passives": {
            "hashes": [54447, 17306, 22419],
            "specialisations": {"set1": [18845], "set2": [44871]},
            "skill_overrides": {"22419": {"name": "Intelligence"}},
        },
    }
    challenge = []

    def fake(url, token=None, form=None):
        if url == server.GGG + "token":
            check = (
                base64.urlsafe_b64encode(
                    hashlib.sha256(form["code_verifier"].encode()).digest()
                )
                .decode()
                .rstrip("=")
            )
            assert challenge == [check] and form["code"] == "test"
            return {"access_token": "test-token"}
        assert token == "test-token"
        if url == server.API:
            return {"characters": [character]}
        assert url == server.API + "/" + server.quote("Тест")
        return {"character": character}

    def authorize(route):
        args = parse_qs(urlsplit(route.request.url).query)
        challenge.append(args["code_challenge"][0])
        assert args["scope"] == ["account:characters"] and args[
            "code_challenge_method"
        ] == ["S256"]
        route.fulfill(
            status=302,
            headers={
                "location": local + "/callback?state=" + args["state"][0] + "&code=test"
            },
        )

    with (
        patch.multiple(
            server,
            HOSTS={host},
            CLIENT="test",
            UA="test",
            CALLBACK=local + "/callback",
            request_json=fake,
            sessions={},
        ),
        sync_playwright() as p,
    ):
        threading.Thread(target=http.serve_forever, daemon=True).start()
        browser = p.chromium.launch(channel="chrome")
        ctx = browser.new_context()
        ctx.route("https://www.pathofexile.com/oauth/authorize*", authorize)
        t = ctx.new_page()
        t.on("pageerror",lambda e:print(e.stack,flush=True))
        t.set_default_timeout(6000)
        t.goto(local)
        t.click("#import")
        t.get_by_text("Войти через Path of Exile").click()
        t.get_by_text("Загрузить дерево").click()

        def verify():
            t.wait_for_selector("dialog label select")
            assert t.evaluate("state.ids.length===0")
            t.click("dialog .gold")
            assert t.evaluate(
                "state.asc==='Witch1'&&state.ids.length===3&&state.attrs[22419]===2&&state.ids.includes('18845')"
            )
            t.click("#undo")
            assert t.evaluate("state.ids.length===0")

        verify()
        assert not server.sessions
        assert "test-token" not in t.evaluate("JSON.stringify(localStorage)")
        xml = b'<PathOfBuilding2><Tree activeSpec="1"><Spec treeVersion="1_0" classInternalId="1" ascendancyInternalId="Witch1" nodes="4739,22419,18845,44871"><WeaponSet1 nodes="18845"/><WeaponSet2 nodes="44871"/><Overrides><AttributeOverride intNodes="22419"/></Overrides></Spec></Tree></PathOfBuilding2>'
        for url in (local, Path("PoE2.html").resolve().as_uri()):
            t.goto(url)
            for raw in [
                json.dumps({"character": character}),
                xml.decode(),
                base64.urlsafe_b64encode(zlib.compress(xml)).decode(),
            ]:
                t.click("#import")
                t.fill("#body textarea", raw)
                t.click("dialog .gold")
                verify()
            t.click("#import")
            plan = {
                "name": "Test",
                "ascendancy": "Witch1",
                "passives": ["spells18", "spells15", "missing"],
            }
            t.set_input_files(
                "dialog input",
                {
                    "name": "demo.build",
                    "mimeType": "application/json",
                    "buffer": json.dumps(plan).encode(),
                },
            )
            t.wait_for_function(
                "document.querySelector('dialog input').files.length===1"
            )
            t.click("dialog .gold")
            t.wait_for_selector("dialog label select")
            assert "missing" in t.text_content("dialog details")
            t.click("dialog .gold")
            assert t.evaluate("state.ids.length===2")
            t.click("#undo")
        browser.close()
        http.shutdown()
        http.server_close()
        print("OK: mock PKCE flow, preview, JSON, PoB XML/code, .build, undo, offline")


if __name__ == "__main__":
    run()
