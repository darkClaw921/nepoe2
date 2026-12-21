"""Offline and served gallery tests, using a fresh browser profile per run."""

import os
from pathlib import Path
import threading
from unittest.mock import patch

from playwright.sync_api import sync_playwright

import server


def check(browser, url, offline=False):
    page = browser.new_page(viewport={"width": 1440, "height": 964}, locale="ru-RU")
    page.set_default_timeout(18000)
    errors, requests = [], []
    page.on("pageerror", lambda e: errors.append(e.stack))
    page.on("request", lambda r: requests.append(r.url[:180]))
    page.add_init_script("""Object.defineProperty(navigator,"clipboard",{
        configurable:true,value:{writeText: async value=>{window.copied=value}}
    })""")

    def click(action, key=None):
        sel = f'button[data-act="{action}"]'
        if key is not None:
            sel += f'[data-key="{key}"]'
        page.locator(sel + ":visible").first.click()

    def stats():
        page.wait_for_selector("#btStats .bt-stats-line", timeout=90000)
        return page.locator("#btStats .bt-stats-line b").first.inner_text()

    def editor():
        page.wait_for_selector("#bpDps", timeout=90000)
        return float(page.get_attribute("#bpDps", "data-value"))

    def viewport(width):
        page.set_viewport_size({"width": width, "height": 830})
        assert page.evaluate("""() => [document.documentElement,by("build"),by("btCatalog"),by("btPreview")].filter(Boolean)
            .every(x=>x.scrollWidth<=x.clientWidth+1)"""), width

    def draft():
        return page.evaluate('localStorage.getItem("poe-draft")')

    try:
        page.goto(url + "?tab=top&build=falling-thunder", wait_until="domcontentloaded")
        original = stats()
        assert page.inner_text(".bt-cover h2") == "Раскаты грома"
        assert page.locator(".bt-pick").count() >= 4
        assert page.evaluate("state.hero==='1' && !state.loadout && !past.length")
        untouched = draft()
        assert page.evaluate("""() => BUILD_GUIDES.every(({build:b})=>{
           let t=structuredClone(b),{graph,start,ascStart}=buildGraph(t);
           pruneTree(t,graph,start,ascStart);
           const list=t.ids.map(id=>graph[id]);
           return t.ids.length===b.ids.length && cost(list,true)<=8 &&
             cost(list,false)<=limit(list)-(100-b.loadout.level);
        })""")
        click("btReset")
        if not offline:
            assert page.url == url + "?tab=top"
        total = page.locator(".bt-pick").count()
        assert total >= 52
        for hero in page.evaluate("Object.keys(classes)"):
            click("btHero", hero)
            assert page.locator(".bt-pick").count() >= 4
            levels = page.locator(".bt-level").all_inner_texts()
            assert any("Первые карты" in label for label in levels)
            assert any("Эндгейм" in label for label in levels)
            assert page.evaluate("Planner.guide().build.hero") == hero
            if not offline:
                slug = page.evaluate("(hero) => DATA.aliases[hero].toLowerCase()", hero)
                assert page.url == url + "?tab=top&class=" + slug

        click("btHero", "")
        page.fill("#btQuery", "ОСТРОВ без билдов")
        assert page.locator(".bt-empty").count() == 1 and page.is_hidden("#btPreview")
        page.fill("#btQuery", "FALLING Thunder")
        assert page.locator("[data-act=btPick][data-key=falling-thunder]").count() == 1
        click("btPick", "falling-thunder")
        assert stats() == original
        click("btStar", "falling-thunder")
        click("btReset")
        click("btStars")
        assert page.locator(".bt-pick").count() == 1
        click("btStars")
        page.fill("#btQuery", "Жертва Оро")
        assert page.locator('.bt-pick[data-key="infernal-step"]').count() == 1
        click("btReset")
        page.select_option("#bt-style", "Ловушки")
        assert page.locator(".bt-pick").count() >= 2
        page.select_option("#bt-stage", "Первые карты")
        assert page.is_visible(".bt-empty")
        click("btReset")
        assert draft() == untouched and page.evaluate("!past.length")

        for n in [1440, 1191, 1024, 940, 901, 880, 768, 760, 390, 360, 320]:
            viewport(n)
        click("btHero", "11")
        click("btPick", "bear-rampage")
        stats()
        viewport(320)
        assert page.is_visible(".bt-cover") and page.is_hidden("#btList")
        page.click("#btTreePreview summary")
        page.wait_for_selector("#btTreePreview svg")
        assert page.locator("#btTreePreview circle").count() == page.evaluate(
            "Planner.guide().build.ids.length + 2"
        )
        page.click("#btGear > summary")
        assert page.locator("#btGear .bt-items").first.locator(
            "details"
        ).count() == page.evaluate(
            "Object.keys(Planner.guide().build.loadout.gear).length"
        )
        page.locator("#btGear .bt-items summary").first.click()
        assert "Оружие" in page.inner_text("#btGear details[open]")
        page.locator("#btGear .bt-items").last.locator("summary").first.click()
        assert "Качество" in page.locator("#btGear details[open]").last.inner_text()
        viewport(320)
        click("btBack")
        assert page.is_visible("#btList")
        if not offline:
            assert page.url == url + "?tab=top&class=druid"
        click("btReset")
        viewport(1440)
        click("btPick", "lightning-arrow")
        before = stats()
        click("btLink")
        expected = (
            url if not offline else "https://nepoe2.ru/"
        ) + "?tab=top&build=lightning-arrow"
        assert page.evaluate("window.copied") == expected
        if not offline:
            assert page.url == expected
        click("btCompare")
        page.wait_for_selector(
            "#btStats .bt-stats-line ~ .bt-stats-line",
            timeout=60000,
        )
        assert "Пример из редактора" in page.inner_text("#btStats")
        assert "%" in page.locator("#btStats .bp-delta").first.inner_text()
        page.click("#save")
        assert "Стрела молнии" in page.input_value("#body input")
        page.click("#body .gold")
        assert page.evaluate('read("poe-builds")[0].data.hero') == "2"
        page.click("#share")
        assert (
            page.evaluate(
                'decode(by("body").querySelector("input").value).loadout.skills[0].id'
            )
            == "LightningArrow"
        )
        page.keyboard.press("Escape")
        assert draft() == untouched

        click("btApply")
        assert editor() > 0 and page.inner_text("#bpDps") == before
        assert page.evaluate(
            'state.hero==="2" && state.asc==="Ranger1" && state.ids.length>70'
        )
        assert page.is_visible("#bpSummary .bp-delta")
        if not offline:
            assert "?tab=build" in page.url
        click("tree")
        assert page.evaluate("active.size>=state.ids.length && hero.value==='2'")
        page.click("#buildTab")
        editor()
        click("view", "top")
        click("btHero", "1")
        click("btPick", "essence-drain")
        page.wait_for_selector(
            "#btStats .bt-stats-line ~ .bt-stats-line", timeout=60000
        )
        assert "Ваша сборка" in page.inner_text("#btStats")
        page.keyboard.press("Control+z")
        assert page.evaluate('state.hero==="2" && past.length>0')
        click("btApply")
        click("close")
        assert page.evaluate('state.hero==="2"')
        click("btApply")
        click("confirm")
        assert editor() > 0
        assert page.evaluate('state.hero==="1"&&state.asc==="Witch3"')
        click("undo")
        editor()
        assert page.evaluate(
            'state.hero==="2" && state.loadout.skills[0].id==="LightningArrow"'
        )
        click("redo")
        editor()
        assert page.evaluate(
            'state.hero==="1" && state.loadout.skills[0].id==="EssenceDrain"'
        )
        restored = draft()
        page.goto(url + "?tab=top&class=monk", wait_until="domcontentloaded")
        page.wait_for_selector(".bt-list")
        assert page.evaluate('Planner.guide().build.hero==="10"')
        assert page.locator(".bt-pick").count() < total
        click("btStars")
        assert page.locator('.bt-pick[data-key="falling-thunder"]').count() == 1
        assert draft() == restored
        page.click("#library")
        page.locator("#body button").filter(has_text="Стрела молнии").click()
        editor()
        assert page.evaluate('state.hero==="2"')
        click("view", "top")
        click("btReset")
        click("btPick", "cyclone")
        assert "23,4%" in page.inner_text(".bt-popularity")
        assert "9SKY" in page.inner_text(".bt-popularity")
        page.click("#btTreePreview summary")
        click("btTree")
        click("confirm")
        assert page.is_visible("main")
        if not offline:
            assert page.url == url
        assert page.evaluate(
            """state.asc==="Duelist1" && state.ids.every(id=>{
              const n=graph[id];
              return n.ascendancyName || (Math.abs(n.x-cx)*z<W/2 && Math.abs(n.y-cy)*z<H/2);
            })"""
        )
        page.click("#buildTab")
        assert editor() > 0
        click("undo")
        assert editor() > 0 and page.evaluate('state.hero==="2"')
        if offline:
            assert not any(x.startswith("http") for x in requests), requests[:4]
        else:
            assert not any(
                x.startswith("http") and not x.startswith(url) for x in requests
            )
        assert not errors, errors
        print(
            "Gallery, trees, search, comparison, favorites, previews, save/share, undo and layout OK",
            url,
        )
    except Exception:
        print(page.url, page.inner_text("#build")[:380], errors[:2])
        raise
    finally:
        page.close()


def run(check_page=check):
    with server.ThreadingHTTPServer(("127.0.0.1", 0), server.Handler) as http:
        host = "127.0.0.1:" + str(http.server_port)
        with patch.object(server, "HOSTS", {host}), sync_playwright() as p:
            threading.Thread(target=http.serve_forever, daemon=True).start()
            engine = p.webkit if os.getenv("BROWSER") == "webkit" else p.chromium
            with engine.launch(
                **({} if engine == p.webkit else {"channel": "chrome"})
            ) as browser:
                check_page(browser, "http://" + host + "/")
                check_page(browser, Path("PoE2.html").resolve().as_uri(), offline=True)
            http.shutdown()


if __name__ == "__main__":
    run()
