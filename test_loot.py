"""Offline browser checks for both distributions. Uses an isolated profile."""
from pathlib import Path
from playwright.sync_api import sync_playwright


def check_selected_item(page):
    page.locator('#lootHeroes [data-hero="2"]').click()
    page.locator("#lootTemplates button").first.click()
    page.click("#lootBatch summary")
    page.locator("#lootBatchPalettes button").nth(2).click()
    page.click("#lootBatchApply")
    page.click("#lootBatch summary")
    page.click("#lootCopy")
    page.locator(".lootRow button").first.click()
    assert page.input_value("#lootText") == "#ffb46a"
    page.locator("#lootPalettes button").last.click()
    page.fill("#lootBorder", "#123456")
    page.select_option("#lootBeam","Blue")
    page.locator("#lootSize").press("ArrowLeft")
    for selector in ["#lootDrops button", ".lootRow.active b"]:
        assert page.locator(selector).first.evaluate("e=>e.style.color") == "rgb(170, 16, 16)"
    assert page.locator(".lootRow b").nth(1).evaluate("e=>e.style.color") == "rgb(255, 180, 106)"
    page.reload()
    page.click("#lootTab")
    page.locator(".lootRow button").first.click()
    assert page.input_value("#lootText") == "#aa1010"
    assert page.input_value("#lootBeam") == "Blue"
    assert page.input_value("#lootSize") == "44"
    with page.expect_download() as event:
        page.click("#lootExport")
    code = event.value.path().read_text().split("\n\n")[0]
    assert 'BaseType == "Divine Orb"' in code
    assert 'SetTextColor 170 16 16' in code and 'SetBorderColor 18 52 86' in code
    assert 'PlayEffect Blue' in code and 'SetFontSize 44' in code
    page.click("#lootInherit")
    assert page.input_value("#lootText") == "#ffb46a"
    assert page.input_value("#lootBeam") == "Red"
    page.click("#lootBatch summary")
    page.select_option("#lootBatchKind", "Bows")
    page.fill("#batch-text", "#112233")
    page.click("#lootBatchApply")
    page.click("#lootBatch summary")
    page.locator(".lootRow").filter(has_text="Луки").locator("button").first.click()
    assert page.input_value("#lootText") == "#112233"
    page.fill("#lootText", "#224466")
    assert page.locator("#lootDrops button").first.evaluate("e=>e.style.color") == "rgb(34, 68, 102)"
    assert "SetTextColor 34 68 102" in page.text_content("#lootCode")
    page.click("#lootInherit")
    assert page.input_value("#lootText") == "#112233"
    page.locator('#lootHeroes [data-hero="1"]').click()


def check_groups(page):
    before = page.text_content("#lootCode")
    page.click("#lootBatch summary")
    page.select_option("#lootBatchKind", "Orbs")
    page.fill("#batch-text", "#123456")
    page.click("#lootBatchApply")
    page.select_option("#lootBatchKind", "One Hand Swords")
    page.fill("#batch-text", "#abcdef")
    page.select_option("#batch-beam", "Blue")
    page.click("#lootBatchApply")
    page.reload()
    page.click("#lootTab")
    with page.expect_download() as event:
        page.click("#lootExport")
    code = event.value.path().read_text()
    blocks = code.strip().split("\n\n")
    assert 'BaseType == "Divine Orb"' in blocks[0]
    assert 'SetTextColor 18 52 86' in blocks[0] and 'PlayEffect Red' in blocks[0]
    assert 'BaseType "Orb"' in code
    assert any('Class == "One Hand Swords"' in b and 'PlayEffect Blue' in b and 'SetTextColor 171 205 239' in b for b in blocks)
    assert next(b for b in blocks if b.startswith("Hide")) in before
    page.click("#lootCheck")
    page.select_option("#lootCategory","Stackable Currency")
    page.fill("#lootFind","Orb")
    colors = page.locator(".catalogCard span:first-child").evaluate_all("els=>els.map(e=>e.style.color)")
    assert len(colors)>20 and set(colors)=={"rgb(18, 52, 86)"}
    page.fill("#lootFind","Scroll of Wisdom")
    assert page.locator(".catalogCard span:first-child").first.evaluate("e=>e.style.color") != "rgb(18, 52, 86)"
    page.fill("#lootFind","")
    page.select_option("#lootCategory","One Hand Swords")
    assert page.locator(".catalogCard").count()>0
    assert page.locator(".catalogCard span:first-child").evaluate_all("els=>els.every(e=>e.style.color==='rgb(171, 205, 239)')")
    page.click("#lootHidden")
    assert "Обычная" in page.inner_text("#lootResults") and "Волшебная" in page.inner_text("#lootResults")
    page.click("#lootReturn")
    page.click("#lootBatch summary")
    # A single currency can override one field and inherit later group edits.
    page.select_option("#lootBatchKind", "Orbs")
    page.select_option("#lootBatchItem", "Divine Orb")
    page.fill("#batch-text", "#fedcba")
    page.click("#lootBatchApply")
    page.select_option("#lootBatchItem", "")
    page.fill("#batch-bg", "#223344")
    page.click("#lootBatchApply")
    page.reload()
    page.click("#lootTab")
    page.click("#lootCheck")
    page.fill("#lootFind","Божественная сфера")
    tag = page.locator(".catalogCard span:first-child").first
    assert tag.evaluate("e=>e.style.color") == "rgb(254, 220, 186)"
    assert tag.evaluate("e=>e.style.backgroundColor") == "rgb(34, 51, 68)"
    page.fill("#lootFind","Сфера возвышения")
    assert tag.evaluate("e=>e.style.color") == "rgb(18, 52, 86)"
    page.fill("#lootFind","Golden Blade")
    page.locator(".catalogItem").first.click()
    assert page.input_value("#lootBatchItem") == "Golden Blade"
    page.fill("#batch-text","#010203")
    page.click("#lootBatchApply")
    with page.expect_download() as download:
        page.click("#lootExport")
    exported = download.value.path().read_text()
    first = exported.split("\n\n")[0]
    assert 'BaseType == "Divine Orb"' in first and "SetTextColor 254 220 186" in first
    assert "SetBackgroundColor 34 51 68" in first and "PlayEffect Red" in first
    assert any('BaseType == "Golden Blade"' in b and "SetTextColor 1 2 3" in b and "PlayEffect Blue" in b for b in exported.split("\n\n"))
    page.click("#lootBatchReset")
    page.select_option("#lootBatchKind", "Orbs")
    page.select_option("#lootBatchItem", "Divine Orb")
    page.click("#lootBatchReset")
    assert page.input_value("#batch-text") == "#123456"
    page.select_option("#lootBatchItem","")
    page.click("#lootBatchReset")
    page.select_option("#lootBatchKind","One Hand Swords")
    page.click("#lootBatchReset")
    assert page.text_content("#lootCode")==before
    page.click("#lootBatch summary")


def check(browser, filename):
    page = browser.new_page(viewport={"width": 1280, "height": 820})
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.set_default_timeout(15000)
    page.goto(Path(filename).resolve().as_uri())
    page.click("#lootTab")
    assert page.is_visible("#loot")
    check_selected_item(page)
    check_groups(page)
    templates = page.locator("#lootTemplates button")
    codes = set()
    portraits = page.locator("#lootHeroes button")
    assert portraits.count() == 10
    for hero in range(10):
        portraits.nth(hero).click()
        assert portraits.nth(hero).get_attribute("aria-pressed") == "true"
        for i in range(3):
            templates.nth(i).click()
            assert templates.nth(i).locator(".lootExample span").count() == (4,5,4)[i]
            assert f"{(4,5,4)[i]} из 6" in page.inner_text("#lootCount")
            code = page.text_content("#lootCode")
            assert code.endswith("\nShow\n")
            assert "Hide\n" in code
            assert ("Rarity <= Magic" in code) == (i != 1)
            if i == 0:
                assert 'Class == "Stackable Currency"' in code
                assert 'Sockets' not in code and 'Quality' not in code
                assert '"Rings"' in code and '"Charms"' in code
                assert 'Rarity == Rare' in code
            assert "undefined" not in code
            codes.add(code)
    assert len(codes) == 30
    page.hover("#lootRules .lootRow:first-child button:first-child")
    assert "Божественная" in page.inner_text("#lootDrops")
    templates.first.hover()
    assert page.locator("#lootDrops button").count() == 4
    templates.first.click()
    page.click("#lootCheck")
    page.select_option("#lootCategory","Stackable Currency")
    assert page.inner_text("#lootHidden") == "Скрыто · 0"
    page.fill("#lootFind","Сфера хаоса")
    assert page.locator(".catalogCard").count() > 0
    page.click("#lootClear")
    page.fill("#lootFind","Gold Ring")
    assert page.locator(".catalogCard").count() == 2
    page.click("#lootHidden")
    assert page.locator(".catalogCard").count() == 2
    assert "Волшебная" in page.inner_text("#lootResults")
    page.check("#lootImproved")
    assert page.locator(".catalogCard").count() == 2
    page.locator(".catalogCard").first.click()
    assert page.input_value("#lootAction") == "Hide"
    templates.last.click()
    page.click("#lootSim")
    assert page.locator("#lootDrops button").count() == 4
    page.locator("#lootDrops button").first.click()
    assert page.inner_text("#lootHeading") == "Божественная сфера"
    page.fill("#lootSearch","божеств")
    assert page.locator(".lootRow").count() == 1
    page.click(".lootToggle")
    assert "скрыто" in page.inner_text("#lootDrops")
    assert templates.last.locator(".lootExample span").count() == 3
    page.click(".lootToggle")
    page.click("#lootPalettes button")
    assert page.input_value("#lootText") == "#fff189"
    templates.nth(1).click()
    page.click("#lootSim")
    page.locator("#lootDrops button").last.click()
    page.click("#body .gold")
    assert page.inner_text("#lootHeading") == "Сапоги"
    assert page.input_value("#lootRarity") == "Magic"
    page.click("#lootNew")
    page.click("#lootConditions summary")
    page.select_option("#lootKind", "Rings")
    page.fill("#lootBase", "Gold Ring")
    page.fill("#lootText", "#123456")
    assert page.locator("#lootDrops button").first.evaluate("el=>el.style.color") == "rgb(18, 52, 86)"
    page.fill("#lootLevel", "70")
    page.click("#lootAdd")
    page.fill("#body input","кольц")
    page.click("#lootChoices button")
    assert page.input_value("#lootKind") == "Rings"
    page.fill("#lootBase", "Gold Ring")
    page.fill("#lootLevel", "75")
    page.select_option("#lootAction", "Hide")
    page.click("#lootDown")
    assert "первым" in page.inner_text("#lootHint")
    page.click("#lootUp")
    assert "скрыто" in page.inner_text("#lootDrops")
    page.click("#lootCopy")
    page.fill("#lootName", "Тест")
    page.reload()
    page.click("#lootTab")
    assert page.input_value("#lootName") == "Тест"
    with page.expect_download() as event:
        page.click("#lootExport")
    file = event.value
    assert file.suggested_filename == "Тест.filter"
    code = file.path().read_text()
    assert code.startswith('Hide\n    Class == "Rings"\n    BaseType == "Gold Ring"')
    assert "SetTextColor 18 52 86" in code and "ItemLevel >= 70" in code
    page.click("#lootConditions summary")
    page.click("#lootRemove")
    assert page.locator(".lootRow").count() == 1
    for width in (390, 768, 1024, 1280):
        page.set_viewport_size({"width":width,"height":810})
        assert page.locator("#loot").evaluate("el=>el.scrollWidth<=el.clientWidth")
    page.click("#tradeTab")
    assert page.is_visible("#market") and not page.is_visible("#loot")
    page.click("#treeTab")
    assert page.is_visible("main")
    assert not errors, errors
    page.close()
    print(filename, "OK")


if __name__ == "__main__":
    with sync_playwright() as p:
        with p.chromium.launch(channel="chrome") as browser:
            for name in ("index.html","PoE2.html"):
                check(browser,name)
