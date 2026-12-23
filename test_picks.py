"""Campaign checkpoints, transitions and endgame filters, offline and served."""

from test_top import run


def check(browser, url, offline=False):
    page = browser.new_page(viewport={"width": 1440, "height": 950}, locale="ru-RU")
    page.set_default_timeout(18000)
    errors, external = [], []
    page.on("pageerror", lambda e: errors.append(e.stack))
    page.on(
        "request",
        lambda req: (
            external.append(req.url[:180])
            if req.url.startswith("http") and not req.url.startswith(url)
            else None
        ),
    )
    page.add_init_script("""Object.defineProperty(navigator,"clipboard",{
        configurable:true,value:{writeText:async value=>{window.copied=value}}
    })""")

    def click(action, key=None):
        button = f'button[data-act="bt{action}"]'
        if key is not None:
            button += f'[data-key="{key}"]'
        page.locator(button + ":visible").first.click()

    def snapshot():
        return page.evaluate("""() => {
            const {id,build:{loadout:p}} = Planner.guide();
            return [id, p.level, p.skills[p.main].id, p.skills[p.main].set,
                p.gear['Weapon 1'].unique, p.gear.Boots?.unique, p.questSpirit];
        }""")

    def ids():
        return page.locator(".bt-pick").evaluate_all(
            "(rows) => rows.map(r=>r.dataset.key)"
        )

    def fit(width):
        page.set_viewport_size({"width": width, "height": 840})
        overflow = page.evaluate("""()=>Array.from(document.querySelectorAll(
            '#build,#btCatalog,#btPreview,#btLevelBar,.bt-goals,.bt-strategy,.bt-milestones'
        )).filter(el=>el.clientWidth && el.scrollWidth>el.clientWidth+1).map(el=>el.id||el.className)""")
        assert not overflow, (width, overflow)

    def stats():
        page.wait_for_selector("#btStats .bt-stats-line", timeout=90000)
        assert page.locator("#btStats .bt-stats-line b").first.inner_text() not in (
            "0",
            "—",
        )

    try:
        page.goto(url + "?tab=top&focus=acts", wait_until="domcontentloaded")
        page.wait_for_selector(".bt-strategy")
        draft = page.evaluate("localStorage.getItem('poe-draft')")
        assert snapshot()[:3] == ["frost-rush", 1, "FragmentationRounds"]
        assert page.input_value("#btLevel") == ""
        assert len(ids()) == 13
        assert "chayula-ice-shot" in ids() and "martial-ice-shot" not in ids()
        assert "4 часа" in page.inner_text(".bt-sample")
        page.click(".bt-shopping summary")
        assert "Чёрное сердце × 2" in page.inner_text(".bt-shopping")
        assert "Greymake" in page.inner_text(".bt-shopping")
        page.click(".bt-shopping summary")
        order = ids()
        click("Milestone", 22)
        assert ids() == order and snapshot()[0] == "frost-rush"
        click("ClearLevel")
        assert page.evaluate("""() => ['.bt-gem i', '#btGear .bp-item'].every(
            s => getComputedStyle(document.querySelector(s)).backgroundImage !== 'none'
        )""")
        page.select_option("#bt-stage", "С экипировкой")
        assert ids() == ["frost-rush"]
        page.fill("#btQuery", "Blackheart")
        assert ids() == ["frost-rush"]
        click("Reset")
        page.select_option("#bt-stage", "С нуля")
        assert len(ids()) == 12 and "frost-rush" not in ids()
        click("Hero", "2")
        click("Pick", "ice-shot-start")
        click("Milestone", 6)
        assert snapshot()[:3] == ["ice-shot-start", 6, "LightningArrow"]
        click("Milestone", 14)
        assert snapshot()[:3] == ["ice-shot-start", 14, "IceShot"]
        assert snapshot()[-1] == 30
        assert page.input_value("#btLevel") == "14"
        assert page.locator(".bt-map [data-node]").count() > 13
        click("Link")
        expected = (url if not offline else "https://nepoe2.ru/") + (
            "?tab=top&build=ice-shot-start&focus=acts&level=14"
        )
        assert page.evaluate("window.copied") == expected
        click("Final")
        assert snapshot()[:3] == ["ice-shot-start", 78, "IceShot"]
        click("Related")
        assert snapshot()[:3] == ["ice-shot", 100, "IceShot"]
        assert "76%" in page.inner_text(".bt-sample")
        assert "124 079" in page.inner_text("#btEdition")
        assert len(ids()) == 18
        page.select_option("#bt-stage", "Боссы")
        assert "decay-blades" in ids() and "gas-arrow" not in ids()
        page.select_option("#bt-stage", "Карты")
        assert "decay-blades" not in ids() and "gas-arrow" in ids()
        assert "eviscerate" in ids()
        click("Pick", "gas-arrow")
        click("Milestone", 14)
        page.fill("#btLevel", "49")
        assert snapshot()[2] == "LightningArrow"
        click("Milestone", 50)
        assert snapshot() == [
            "gas-arrow",
            50,
            "GasArrow",
            3,
            "The_Flame_of_Hope",
            "Birth_of_Fury",
            60,
        ]
        stats()
        click("Related")
        assert snapshot()[:3] == ["cluster-trap", 1, "FreezingTrap"]
        click("Focus", "endgame")
        assert snapshot()[0] == "eviscerate"
        assert page.input_value("#bt-stage") == ""
        assert "77%" in page.inner_text(".bt-sample")
        for width in (1024, 901, 900, 760, 390, 320):
            fit(width)
        click("Pick", "wild-pack")
        click("Milestone", 22)
        assert snapshot()[2] == "WildProtector"
        page.select_option("#btAscPoints", "0")
        assert snapshot()[2] == "LightningSpear"
        assert page.locator(".bt-supports > span").count() == 2
        fit(320)
        click("Back")
        click("ClearLevel")
        click("Focus", "acts")
        click("Pick", "frost-rush")
        click("Milestone", 22)
        fit(320)
        assert page.evaluate("localStorage.getItem('poe-draft')") == draft
        assert page.evaluate("!past.length")
        click("Apply")
        page.wait_for_selector("#bpDps", timeout=90000)
        assert page.evaluate(
            "state.loadout.level===22 && state.loadout.questSpirit===30"
        )
        page.click('button[data-act="view"][data-key="config"]')
        field = 'select[data-field="questSpirit"]'
        assert page.input_value(field) == "30"
        page.select_option(field, "60")
        assert page.evaluate("state.loadout.questSpirit===60")
        page.reload(wait_until="domcontentloaded")
        if offline:
            page.locator('button[data-act="view"][data-key="plan"]').first.click()
        page.wait_for_selector("#bpDps", timeout=90000)
        assert page.evaluate("state.loadout.questSpirit===60")
        fit(1440)
        page.goto(url + "?tab=top&build=gas-arrow&focus=endgame&level=50")
        page.wait_for_selector(".bt-strategy")
        assert snapshot()[:3] == ["gas-arrow", 50, "GasArrow"]
        click("Focus", "")
        assert len(ids()) >= 56
        page.goto(url + "?tab=top&class=monk&focus=endgame")
        page.wait_for_selector(".bt-pick")
        saved = page.evaluate("localStorage.getItem('poe-draft')")
        page.fill("#btQuery", "монах через стрелы")
        assert ids() == ["chayula-ice-shot", "martial-ice-shot"]
        click("Pick", "martial-ice-shot")
        assert snapshot()[:3] == ["martial-ice-shot", 96, "IceShot"]
        assert "Решимость Гарухан" in page.inner_text(".bt-supports")
        assert "Гамбит Кадиро" in page.text_content("#btGear")
        click("Milestone", 65)
        assert "Решимость Гарухан" not in page.inner_text(".bt-supports")
        assert "Призрачный танец" in page.inner_text(".bt-switch")
        stats()
        fit(320)
        fit(1440)
        page.goto(url + "?tab=top&build=chayula-ice-shot&focus=acts&level=14")
        page.wait_for_selector(".bt-strategy")
        assert snapshot()[:3] == ["chayula-ice-shot", 14, "LightningArrow"]
        click("Milestone", 15)
        assert snapshot()[:3] == ["chayula-ice-shot", 15, "IceShot"]
        assert "Очередь" in page.inner_text(".bt-switch")
        click("Milestone", 41)
        assert "Охлаждение" in page.inner_text(".bt-supports")
        assert "Выбор силы" in page.text_content("#btSteps")
        stats()
        assert "3 огня Чаюлы" in page.inner_text("#btStats")
        page.select_option("#btAscPoints", "0")
        assert "Проход в Разлом" not in page.inner_text(".bt-switch b")
        stats()
        assert "огня Чаюлы" not in page.inner_text("#btStats")
        assert page.evaluate("localStorage.getItem('poe-draft')") == saved
        page.goto(url + "?tab=top&build=chayula-ice-shot&level=90")
        page.wait_for_selector(".bt-cover")
        page.click("#btSteps > summary")
        click("Step", "52395")
        click("Tree")
        page.locator('button[data-act="confirm"]').click()
        page.wait_for_selector("#treeRoute")
        assert "Выбор силы" in page.inner_text("#routeName")
        page.click("#buildTab")
        page.wait_for_selector("#bpDps", timeout=90000)
        full = float(page.get_attribute("#bpDps", "data-value"))
        page.click('button[data-act="view"][data-key="config"]')
        flames = page.locator('input[data-field="cfg:purpleFlameStacks"]')
        assert flames.input_value() == "3"
        flames.fill("0")
        flames.blur()
        page.wait_for_function(
            """original => {
              const dps = Number(document.querySelector('#bpDps')?.dataset.value);
              return dps > 0 && dps < original && state.loadout.config.purpleFlameStacks === 0;
            }""",
            arg=full,
        )
        fit(320)
        flames.fill("")
        flames.blur()
        page.wait_for_function("state.loadout.config.purpleFlameStacks == null")
        gear = page.evaluate("JSON.stringify(state.loadout.gear)")
        fit(1440)
        page.goto(url + "?tab=top&build=chayula-ice-shot&level=65")
        page.click("#btSteps > summary")
        click("Step", "52395")
        click("TreeOnly")
        page.locator('button[data-act="confirm"]').click()
        page.wait_for_selector("#treeRoute")
        assert "Выбор силы" in page.inner_text("#routeName")
        assert page.evaluate("state.loadout.config.purpleFlameStacks == null")
        assert page.evaluate("JSON.stringify(state.loadout.gear)") == gear
        assert not errors, errors
        assert not external, external[:3]
        print("Campaign, endgame, swaps, rewards, links and mobile OK", url)
    except Exception:
        print(page.url, page.inner_text("#build")[:400], errors[:2])
        raise
    finally:
        page.close()


if __name__ == "__main__":
    run(check)
