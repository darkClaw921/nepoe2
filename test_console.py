"""Test console OAuth and publishing without contacting a real account."""

from pathlib import Path
from urllib.parse import parse_qs, urlsplit
from unittest.mock import patch
import threading
from playwright.sync_api import sync_playwright
import server


def run():
    http = server.ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
    host = f"127.0.0.1:{http.server_port}"
    local = "http://" + host
    records = [dict(id="other", realm="pc", filter_name="Other")]
    writes = []

    def fake(url, token=None, form=None, payload=None):
        if url == server.GGG + "token":
            assert form["scope"] == "account:item_filter"
            return dict(access_token="only-server", scope=form["scope"])
        assert token == "only-server"
        if url == server.FILTER_API:
            return {"filters": records}
        assert url.endswith("?validate=true")
        writes.append(payload)
        if "filter_name" in payload:
            assert (
                payload["realm"] == "poe2"
                and url == server.FILTER_API + "?validate=true"
            )
            f = dict(id=f"filter{len(records)}", **payload)
            records.append(f)
        else:
            assert url == server.FILTER_API + "/filter1?validate=true"
            assert set(payload) == {"filter"}
            f = records[1]
        return {"filter": dict(f, validation={"valid": True})}

    def auth(route):
        opts = parse_qs(urlsplit(route.request.url).query)
        assert opts["scope"] == ["account:item_filter"] and opts[
            "code_challenge_method"
        ] == ["S256"]
        route.fulfill(
            status=302,
            headers={"location": local + "/callback?code=ok&state=" + opts["state"][0]},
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
        ctx = browser.new_context(permissions=["clipboard-read", "clipboard-write"])
        ctx.route("https://www.pathofexile.com/oauth/authorize*", auth)
        page = ctx.new_page()
        page.set_default_timeout(5500)
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(local + "/?tab=loot")
        page.locator("#lootPalettes button").last.click()
        page.click("#lootCopyCode")
        page.wait_for_selector('#toast:has-text("Код фильтра скопирован")')
        with page.expect_download() as exported:
            page.click("#lootExport")
        assert (
            page.evaluate("navigator.clipboard.readText()")
            == exported.value.path().read_text()
        )
        page.evaluate(
            "Object.defineProperty(navigator, 'clipboard', {value: undefined, configurable: true})"
        )
        page.click("#lootCopyCode")
        assert page.locator("dialog textarea").evaluate(
            "el=>el.value.slice(el.selectionStart,el.selectionEnd)"
        ) == page.text_content("#lootCode")
        page.click("#close")
        page.evaluate("delete navigator.clipboard")
        page.click("#lootConsole")
        page.get_by_text("Войти через Path of Exile").click()
        page.get_by_text("Установить в аккаунт").click()
        page.wait_for_selector('.syncStatus:has-text("Сохранено")')
        assert len(writes) == 1 and not writes[0]["public"]
        assert writes[0]["filter"] == page.text_content("#lootCode")
        assert page.locator(".consoleSync select option").count() == 2
        assert "only-server" not in page.content()
        page.once("dialog", lambda d: d.accept())
        page.get_by_text("Обновить в аккаунте").click()
        page.wait_for_function(
            "document.querySelector('.syncStatus').innerText.includes('Сохранено')"
        )
        assert len(writes) == 2
        page.select_option(".consoleSync select", "")
        page.check(".consoleSync input[type=checkbox]")
        page.once("dialog", lambda d: d.dismiss())
        page.get_by_text("Установить в аккаунт").click()
        assert len(writes) == 2
        page.once("dialog", lambda d: d.accept())
        page.get_by_text("Установить в аккаунт").click()
        page.wait_for_function(
            "document.querySelector('.consoleSync img[alt^=Подписаться]')?.naturalWidth>0"
        )
        assert writes[-1]["public"] and page.locator("a[href$=filter2]").count() == 1
        page.get_by_text("Выйти", exact=True).click()
        page.click("#close")
        server.CLIENT = ""
        page.reload()
        page.click("#lootConsole")
        page.get_by_text("Скопировать код", exact=True).click()
        assert page.evaluate("navigator.clipboard.readText()") == page.text_content(
            "#lootCode"
        )
        page.get_by_text("QR-код для опубликованного фильтра").click()
        page.fill(
            ".consoleSync input[type=url]",
            "https://pathofexile2.com/ru/item-filter/public123",
        )
        page.wait_for_function(
            "document.querySelector('.consoleSync details img[alt^=Подписаться]')?.naturalWidth>0"
        )
        assert not server.sessions
        page.goto(Path("PoE2.html").resolve().as_uri() + "?tab=loot")
        page.click("#lootConsole")
        page.wait_for_function(
            "document.querySelector('.manualPanel img')?.naturalWidth>0"
        )
        assert not errors, errors
        browser.close()
    http.shutdown()
    http.server_close()
    print(
        "Console OAuth, private create, update, public confirmation, QR and manual install OK"
    )


if __name__ == "__main__":
    run()
