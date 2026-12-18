"""Build editor integration tests. Local server, isolated profile, no game account."""

import base64
import json
import os
from pathlib import Path
import threading
from unittest.mock import patch
import zlib

from playwright.sync_api import sync_playwright

import server


BOW = """Класс предмета: Луки
Редкость: Редкий
Пепел ветра
Короткий лук
--------
Физический урон: 15-28
--------
Уровень предмета: 20
--------
Добавляет от 8 до 14 физического урона
9% повышение скорости атаки"""

XML = """<PathOfBuilding2>
  <Build level="20" className="Ranger" mainSocketGroup="1" />
  <Tree activeSpec="1"><Spec classInternalId="2" nodes="" treeVersion="1_0"/></Tree>
  <Items activeItemSet="2">
    <Item id="4">Rarity: RARE
Twisted String
Shortbow
Quality: 0
Item Level: 20
Implicits: 0
Adds 8 to 14 Physical Damage
9% increased Attack Speed</Item>
    <ItemSet id="1" />
    <ItemSet id="2" weaponSet="2">
      <Slot name="Weapon 1 Swap" itemId="4"/>
    </ItemSet>
  </Items>
  <Skills activeSkillSet="1"><SkillSet id="1"><Skill includeInFullDPS="true">
     <Gem nameSpec="Lightning Arrow" gemId="Metadata/Items/Gems/SkillGemLightningArrow" level="4" quality="0"/>
     <Gem nameSpec="Lightning Attunement" gemId="Metadata/Items/Gems/SupportGemLightningInfusion" level="1" />
  </Skill></SkillSet></Skills>
</PathOfBuilding2>"""

CHARACTER = {
    "character": {
        "class": "Ranger",
        "level": 20,
        "name": "Тест",
        "realm": "poe2",
        "passives": {"hashes": []},
        "equipment": [
            {
                "baseType": "Shortbow",
                "name": "Twisted String",
                "inventoryId": "Weapon",
                "ilvl": 20,
                "rarity": "Rare",
                "explicitMods": [
                    {
                        "description": "Adds 8 to 14 Physical Damage",
                        "flags": {"fractured": True},
                    },
                    {"description": "9% increased Attack Speed"},
                ],
            }
        ],
        "skills": [
            {
                "baseType": "Lightning Arrow",
                "properties": [{"name": "Level", "values": [["4", 0]]}],
                "socketedItems": [{"typeLine": "Lightning Attunement"}],
            }
        ],
        "jewels": [
            {
                "inventoryId": "PassiveJewels",
                "x": 0,
                "rarity": "Magic",
                "baseType": "Emerald",
                "ilvl": 15,
            }
        ],
    }
}


def check(browser, url, offline=False):
    page = browser.new_page(viewport={"width": 1400, "height": 960})
    errors, requests = [], []
    page.on("pageerror", lambda exc: errors.append(exc.stack))
    page.on("request", lambda req: requests.append(req.url[:120]))
    page.set_default_timeout(10000)

    def click(action, key=None):
        select = f'button[data-act="{action}"]'
        if key is not None:
            select += f'[data-key="{key}"]'
        page.locator(select + ":visible").first.click()

    def field(key):
        return page.locator(f'[data-field="{key}"]:visible').first

    def dps():
        page.wait_for_function(
            "document.getElementById('bpDps') || document.querySelector('#bpSummary details:not(.bp-issues details)')",
            timeout=60000,
        )
        value = page.locator("#bpDps")
        assert value.count(), page.inner_text("#bpSummary")
        return float(value.get_attribute("data-value") or 0)

    def choose(key, value):
        field(key).select_option(str(value))

    def set_value(key, value):
        target = field(key)
        target.fill(str(value))
        target.press("Tab")

    try:
        page.goto(url)
        assert page.is_visible("main")
        if not offline:
            assert not any("pob-engine" in x or "build-data" in x for x in requests)
        page.click("#buildTab")
        assert abs(dps() - 26.75) < 0.001
        assert not page.is_visible("main")
        assert page.evaluate("state.loadout.example")
        click("granted")
        wand_dps = dps()
        assert wand_dps > 40
        assert "Увядший жезл · ур. 5" in page.inner_text("#bpGrantInfo")
        click("slot", "Weapon 1")
        set_value("value:implicit:0", 4)
        assert 0 < dps() < wand_dps
        click("apply")
        dps()
        assert "Увядший жезл · ур. 4" in page.inner_text("#bpGrantInfo")
        click("slot", "Weapon 1")
        click("unequip")
        assert dps() == 0
        assert "нет предмета" in page.inner_text("#bpSummary")
        click("undo")
        assert 0 < dps() < wand_dps
        click("undo")
        assert dps() == wand_dps
        click("undo")
        assert dps() == 26.75
        click("slot", "Amulet")
        page.fill("#bpQuery", "Lament Amulet")
        click("choose", "FourAmuletB1a")
        choose("choice", 2)
        assert "Вестник льда" in page.inner_text(".bp-implicit")
        assert page.locator('[data-field^="value:implicit:"]').count() == 1
        click("apply")
        dps()
        assert "Вестник льда" in page.inner_text("#bpGranted")
        assert "Северная броня" not in page.inner_text("#bpGranted")
        click("undo")
        assert dps() == 26.75
        # State changes made on the map have to affect the very next calculation.
        page.click("#treeTab")
        page.evaluate("choose(graph[4739]);choose(graph[22419])")
        page.locator("#body button").filter(has_text="Интеллект").click()
        page.click("#buildTab")
        assert 29 < dps() < 30
        assert page.inner_text(".bp-attr2 b") == "37"
        page.click("#treeTab")
        page.evaluate("choose(graph[28544])")
        if page.is_visible("#body .actions"):
            page.locator("#body button").filter(has_text="Интеллект").click()
        page.click("#buildTab")
        before_jewel = dps()
        page.click("#bpJewels summary")
        click("slot", "Jewel 28544")
        page.fill("#bpQuery", "Sapphire")
        click("choose", "JewelInt")
        page.fill("#bpModQuery", "урона от чар")
        click("addMod")
        click("apply")
        assert dps() > before_jewel
        click("undo")
        assert dps() == before_jewel
        click("undo")
        click("undo")
        dps()
        assert page.inner_text(".bp-attr2 b") == "32"
        click("undo")
        assert dps() == 26.75
        choose("set", 2)
        assert 29 < dps() < 30
        click("pin")
        choose("hero", 2)
        click("example")
        click("confirm")
        original = dps()
        assert 37 < original < 39
        assert page.locator("#bpSummary .bp-delta").count()
        assert "Стрела молнии" in page.inner_text("#bpSummary")
        choose("set", 2)
        assert dps() != original
        choose("set", 1)
        assert dps() == original

        click("slot", "Weapon 1")
        assert dps() == original
        assert "DPS оружия" in page.inner_text("#bpLocal")
        page.fill("#bpModQuery", "скорости атаки")
        assert "Ур. 11" in page.inner_text("#bpCandidates")
        click("availability", "no")
        assert "Нужен ур. предмета 37" in page.inner_text("#bpCandidates")
        click("availability", "yes")
        click("addMod")
        boosted = dps()
        assert boosted > original
        assert page.evaluate("state.loadout.gear['Weapon 1'].mods.length") == 1
        assert page.locator(".bp-currentmod").count() == 2
        assert "Доступны · 0" in page.inner_text("#bpCandidates")
        click("craftMode", "chaos")
        page.fill("#bpModQuery", "скорости атаки")
        assert "Вместо №2" in page.inner_text("#bpCandidates")
        click("lock", 1)
        assert "Доступны · 0" in page.inner_text("#bpCandidates")
        click("undoItem")
        assert "Вместо №2" in page.inner_text("#bpCandidates")
        click("orb", "exalt")
        assert page.locator(".bp-currentmod").count() == 3
        click("undoItem")
        assert dps() == boosted
        click("apply")
        assert dps() == boosted
        assert page.evaluate("state.loadout.gear['Weapon 1'].mods.length") == 2
        click("undo")
        assert dps() == original
        click("redo")
        assert dps() == boosted
        click("slot", "Ring 2")
        click("category", "paste")
        page.fill("#bpPaste", BOW)
        click("parse")
        assert field("slot").input_value() == "Weapon 1"
        assert page.locator(".bp-currentmod").count() == 2
        assert dps() == boosted
        click("cancel")
        click("slot", "Amulet")
        click("category", "unique")
        page.fill("#bpQuery", "Astramentis")
        click("choose", "Astramentis")
        assert "Астраментис" in page.inner_text(".bp-object")
        assert page.locator(".bp-fixed").count()
        assert page.locator("[data-act=orb][data-key=chaos]").is_disabled()
        assert page.locator("[data-act=orb][data-key=divine]").is_enabled()
        click("apply")
        dps()
        assert page.evaluate("state.loadout.gear.Amulet.unique") == "Astramentis"
        click("pickSkill")
        page.fill("#bpQuery", "Искра")
        click("choose", "Spark")
        spark = dps()
        assert 0 < spark != boosted
        click("pickSupport")
        page.fill("#bpQuery", "Власть молний")
        click("choose", "AddedLightningDamageSupport")
        linked = dps()
        assert linked != spark
        assert "Усиливает" in page.inner_text("#bpLink0")
        field("support:0").uncheck()
        assert dps() == spark
        set_value("gemLevel", 10)
        assert dps() > spark
        click("main", 0)
        dps()
        click("view", "config")
        choose("cfg:enemyIsBoss", "Pinnacle")
        boss = dps()
        field("cfg:conditionEnemyShocked").check()
        shocked = dps()
        assert shocked > boss
        click("view", "details")
        assert dps() == shocked
        assert "Молния" in page.inner_text("#bpDetails")
        assert "Максимальный пережитый удар" in page.inner_text("#bpDetails")
        click("impact")
        page.wait_for_function(
            "document.getElementById('bpImpact').innerText.includes('Свернуть')",
            timeout=45000,
        )
        assert "Поддержка" in page.inner_text("#bpImpact")
        assert "−100%" in page.inner_text("#bpImpact")
        assert dps() == shocked
        click("impact")
        for width in [320, 390, 768, 1024, 1191, 1280]:
            page.set_viewport_size({"width": width, "height": 840})
            for view in ["plan", "craft", "config", "details"]:
                click("view", view)
                assert page.evaluate(
                    """()=>['header','#build','.bp-shell','.bp-card'].every(sel=>[...document.querySelectorAll(sel)].every(el=>el.scrollWidth<=el.clientWidth+1))"""
                ), (width, view)
        page.set_viewport_size({"width": 1400, "height": 960})
        click("view", "plan")
        page.click("#save")
        assert "Стрела молнии" in page.input_value("#body input")
        page.fill("#body input", "Тест комплекта")
        page.click("#body .gold")
        page.click("#share")
        code = page.input_value("#body input")
        page.click("#close")
        assert page.evaluate("JSON.parse(atob(encode())).loadout.skills.length") == 3
        click("blank")
        click("confirm")
        assert dps() == 0
        page.click("#share")
        page.fill("#body input", code)
        page.locator("#body button").filter(has_text="Загрузить код").click()
        assert dps() == shocked
        assert (
            page.evaluate(
                "JSON.parse(localStorage['poe-builds'])[0].data.loadout.gear.Amulet.unique"
            )
            == "Astramentis"
        )
        if not offline:
            page.reload()
            page.click("#buildTab")
            assert dps() == shocked
        for text in [
            base64.urlsafe_b64encode(zlib.compress(XML.encode())).decode(),
            json.dumps(CHARACTER),
        ]:
            page.click("#import")
            page.fill("#body textarea", text)
            page.click("#body .gold")
            page.wait_for_selector("#body .bp-include")
            if not text.startswith("{"):
                sets = page.locator("#body select").last
                assert sets.input_value() == "2"
                assert "предметы (1)" in page.inner_text("#body .bp-include")
                sets.select_option("1")
                assert "предметы (0)" in page.inner_text("#body .bp-include")
                sets.select_option("2")
            page.click("#body .gold")
            assert dps() > 0
            assert page.evaluate(
                "state.loadout.skills[0].id==='LightningArrow' && state.loadout.skills[0].supports[0].id==='AddedLightningDamageSupport'"
            )
            assert page.evaluate("state.loadout.gear['Weapon 1'].mods.length===2")
        assert page.evaluate(
            "state.loadout.gear['Weapon 1'].mods[0].locked && !!state.loadout.gear['Jewel 26725']"
        )
        if offline:
            assert not any(x.startswith("http") for x in requests)
        assert not errors, errors
    except Exception:
        print(page.inner_text("#build")[-450:], errors)
        raise
    finally:
        page.close()
    print(
        "Build editor, gear, gems, craft, comparisons, saves, imports and narrow layouts OK",
        url,
    )


def run():
    with server.ThreadingHTTPServer(("127.0.0.1", 0), server.Handler) as http:
        host = "127.0.0.1:" + str(http.server_port)
        with patch.object(server, "HOSTS", {host}), sync_playwright() as p:
            threading.Thread(target=http.serve_forever, daemon=True).start()
            engine = p.webkit if os.getenv("BROWSER") == "webkit" else p.chromium
            with engine.launch(
                **({} if engine == p.webkit else {"channel": "chrome"})
            ) as browser:
                check(browser, "http://" + host + "/")
                check(browser, Path("PoE2.html").resolve().as_uri(), offline=True)
            http.shutdown()


if __name__ == "__main__":
    run()
