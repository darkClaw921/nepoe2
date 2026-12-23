"""Level-specific recommendations from the gallery, editor and tree."""

from test_top import run


def check(browser, url, offline=False):
    page = browser.new_page(viewport={"width": 1440, "height": 954}, locale="ru-RU")
    page.set_default_timeout(15000)
    errors, requests = [], []
    page.on("pageerror", lambda error: errors.append(error.stack))
    page.on("request", lambda request: requests.append(request.url[:200]))
    page.add_init_script("""Object.defineProperty(navigator,"clipboard",{
        configurable:true,value:{writeText:async value=>{window.copied=value}}
    })""")

    def click(action, key=None):
        selector = f'button[data-act="{action}"]'
        if key is not None:
            selector += f'[data-key="{key}"]'
        page.locator(selector + ":visible").first.click()

    def fit(*widths):
        for width in widths:
            page.set_viewport_size({"width": width, "height": 852})
            overflow = page.evaluate(
                """()=>[document.documentElement,by('build'),by('btCatalog'),by('btPreview'),by('btLevelBar'),by('treeRoute')].filter(el=>el&&el.clientWidth&&el.scrollWidth>el.clientWidth+1).map(el=>[el.id,el.scrollWidth,el.clientWidth])"""
            )
            assert not overflow, (width, overflow)

    def stats():
        page.wait_for_selector("#btStats .bt-stats-line", timeout=90000)
        return page.locator("#btStats .bt-stats-line b").first.inner_text()

    try:
        page.goto(url + "?tab=top&class=ranger&level=35", wait_until="domcontentloaded")
        page.wait_for_selector("#btLevel")
        assert page.input_value("#btLevel") == "35"
        assert page.evaluate(
            "Planner.guide().id==='lightning-arrow' && Planner.guide().build.hero==='2'"
        )
        original = page.evaluate("localStorage.getItem('poe-draft')")
        assert page.evaluate(
            "Planner.guide().progress.points===44 && Planner.guide().build.ids.length===46"
        )
        assert page.locator(".bt-route-item").count() == 46
        assert "Ур. 22" in page.locator(".bt-route-item.bt-asc").first.text_content()
        assert "Выбор в узлах" in page.inner_text(".bt-attrs")
        assert page.locator(".bt-map [data-node]").count() == 46
        assert page.locator(".bt-map .bt-here").count() == 1
        assert page.locator(".bt-map circle[opacity]").count() == 5
        assert page.input_value("#btStepRange") == "1"
        click("btNext")
        assert page.input_value("#btStepRange") == "2"
        click("btPrev")
        page.click("#btSteps > summary")
        target = page.locator(".bt-route-item").nth(4)
        node = target.get_attribute("data-key")
        target.click()
        assert page.locator(".bt-map .bt-here").get_attribute("data-node") == node
        click("btJump", "btGear")
        assert page.is_visible("#btGear .bt-items")
        base = stats()
        assert base not in ("0", "—")
        page.fill("#btLevel", "1")
        assert page.is_visible("#btGear .bt-items")
        assert page.evaluate(
            "Planner.guide().build.ids.length===0 && !Planner.guide().build.asc"
        )
        assert not page.locator("#btStepRange").count()
        assert "2-м" in page.inner_text("#btTreePreview")
        assert stats() != base
        page.fill("#btLevel", "12")
        click("btPick", "ice-shot")
        assert page.evaluate(
            "Planner.guide().build.loadout.skills[0].id==='LightningArrow'"
        )
        assert "14-го" in page.inner_text(".bt-advice")
        page.fill("#btLevel", "14")
        assert page.evaluate("Planner.guide().build.loadout.skills[0].id==='IceShot'")
        page.fill("#btLevel", "101")
        click("btMatch")
        assert not page.evaluate("by('btLevel').checkValidity()")
        page.fill("#btLevel", "35")
        page.select_option("#btBonus", "4")
        page.select_option("#btAscPoints", "0")
        assert page.evaluate(
            "Planner.guide().build.ids.length===38 && !Planner.guide().build.asc"
        )
        assert page.input_value("#btBonus") == "4"
        page.press("#btLevel", "Enter")
        click("btLink")
        expected = (
            url if not offline else "https://nepoe2.ru/"
        ) + "?tab=top&build=lightning-arrow&level=35&bonus=4&ascend=0"
        assert page.evaluate("window.copied") == expected
        if not offline:
            assert page.url == expected
        assert page.evaluate("localStorage.getItem('poe-draft')") == original
        page.click("#share")
        assert page.evaluate(
            "decode(by('body').querySelector('input').value).progression.bonus===4"
        )
        page.keyboard.press("Escape")
        page.click("#save")
        assert "35" in page.input_value("#body input")
        page.click("#body .gold")
        assert page.evaluate("read('poe-builds')[0].data.progression.ascend===0")
        fit(1440, 1150, 1024, 996, 901, 900, 761, 740, 390, 360, 320)
        click("btBack")
        fit(320, 390)
        click("btMatch")
        assert page.is_visible("#btPreview") and not page.is_visible("#btList")
        click("btNext")
        click("btTree")
        page.wait_for_selector("#treeRoute")
        fit(320, 360, 390, 768, 1200)
        assert page.inner_text("#limit") == "38" and page.inner_text("#alimit") == "0"
        assert page.evaluate(
            "pinned.id===state.ids[1] && state.loadout.level===35 && state.ids.length===38"
        )
        page.click("#routeNext")
        assert page.evaluate("pinned.id===state.ids[2]")
        page.click("#routePrev")
        assert page.evaluate("pinned.id===state.ids[1]")
        if not offline:
            assert "level=" not in page.url
        page.reload(wait_until="domcontentloaded")
        # file: keeps its original ?tab=top query when changing tabs.
        if offline:
            page.click("#treeTab")
        page.wait_for_selector("#treeRoute")
        assert page.evaluate(
            "state.progression.level===35 && state.progression.ascend===0"
        )
        page.click("#routeDetach")
        assert page.is_hidden("#treeRoute")
        assert page.inner_text("#limit") == "123" and page.evaluate(
            "state.ids.length===38"
        )
        page.click("#undo")
        page.click("#routeEdit")
        page.wait_for_selector("#btLevel")
        assert page.input_value("#btLevel") == "35"
        assert page.input_value("#btBonus") == "4"
        assert "38" in page.inner_text(".bt-change summary")
        before = page.evaluate("JSON.stringify(state.loadout.gear)")
        page.fill("#btLevel", "42")
        page.select_option("#btAscPoints", "4")
        click("btTreeOnly")
        click("confirm")
        page.wait_for_selector("#treeRoute")
        assert page.evaluate(
            "state.ids.length===49 && state.loadout.level===42 && state.asc==='Ranger1'"
        )
        assert page.evaluate("JSON.stringify(state.loadout.gear)") == before
        page.click("#undo")
        assert page.evaluate(
            "!state.asc && state.loadout.level===35 && state.ids.length===38"
        )
        page.click("#redo")
        assert page.inner_text("#limit") == "45"
        page.click("#buildTab")
        page.wait_for_selector("[data-field=level]")
        page.fill("[data-field=level]", "56")
        page.press("[data-field=level]", "Tab")
        assert page.evaluate("state.progression.treeOnly && state.loadout.level===56")
        assert page.evaluate("JSON.stringify(state.loadout.gear)") == before
        click("levelGuide")
        assert page.input_value("#btLevel") == "56"
        assert page.evaluate(
            "Planner.guide().build.hero==='2' && Planner.guide().build.loadout.level===56"
        )
        page.select_option("#btBonus", "")
        page.select_option("#btAscPoints", "")
        page.fill("#btLevel", "100")
        assert page.evaluate(
            "Planner.guide().progress.points===123 && Planner.guide().progress.cap.ascend===8"
        )
        assert page.locator(".bt-route-item").count() == 131
        click("btClearLevel")
        assert page.evaluate("!Planner.guide().progress")
        assert not page.locator("#btBonus").count()

        # An editor level change should match the same guide's gallery preview.
        page.goto(url + "?tab=top&build=chayula-ice-shot&level=10")
        page.wait_for_selector("#btUpgrades")
        assert "ур. 15" in page.inner_text("#btUpgrades")
        page.fill("#btLevel", "55")
        target = page.evaluate("Planner.guide().build")
        assert len(target["loadout"]["skills"][0]["supports"]) == 4
        page.fill("#btLevel", "10")
        click("btApply")
        click("confirm")
        field = page.locator('[data-field="level"]')
        weapon = page.locator('[data-act="slot"][data-key="Weapon 1"] .bp-slotname')
        supports = page.locator(".bp-support summary")
        original = page.evaluate("state")
        assert weapon.inner_text() == "Короткий лук"
        assert supports.count() == 2
        assert "ур. 15" in page.inner_text("#bpUpgrades")
        field.fill("55")
        field.press("Enter")
        assert page.evaluate("state") == target
        assert weapon.inner_text() == "Лук с двойными плечами"
        assert supports.count() == 4 and "Охлаждение" in supports.all_inner_texts()
        assert "Ледяной выстрел" in page.inner_text(".bp-geminfo h3")
        assert page.evaluate("read('poe-draft')") == target
        click("undo")
        assert page.evaluate("state") == original
        click("redo")
        assert page.evaluate("state") == target
        fit(390, 320)
        page.goto(url + "?tab=build", wait_until="domcontentloaded")
        field.wait_for()
        assert field.input_value() == "55"
        field.fill("10")
        page.wait_for_function("state.loadout.level === 10")
        assert page.evaluate("state") == original
        assert supports.count() == 2
        field.fill("101")
        field.press("Tab")
        assert field.input_value() == "10" and page.evaluate("state") == original
        click("slot", "Boots")
        click("unequip")
        field.fill("55")
        field.press("Tab")
        assert page.evaluate("!state.loadout.gear.Boots && state.loadout.level === 55")
        assert supports.count() == 4 and weapon.inner_text() == "Лук с двойными плечами"
        click("levelGuide")
        assert page.evaluate("Planner.guide().id==='chayula-ice-shot'")
        assert page.input_value("#btLevel") == "55"
        click("btClearLevel")
        click("btApply")
        click("confirm")
        field.fill("10")
        field.press("Tab")
        assert page.evaluate("state") == original
        assert not errors, errors
        assert not [
            r
            for r in requests
            if r.startswith("http") and (offline or not r.startswith(url))
        ]
        print(
            "OK Level routes, loadouts, steps, rewards, comparison, shares, save, restore, editor, mobile",
            url,
        )
    except Exception:
        print(page.url, page.inner_text("#build")[:260], errors[:2])
        raise
    finally:
        page.close()


if __name__ == "__main__":
    run(check)
