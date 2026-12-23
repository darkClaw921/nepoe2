"""Exercise real browser OCR with a changing synthetic camera and deterministic quotes."""

import base64
import gzip
import json
from urllib.parse import unquote, urlsplit

from test_top import run

CAMERA = """
let source = document.createElement('canvas');
source.width=1080; source.height=1440;
const ctx=source.getContext("2d");
window.paint=(title,base,stat)=>{
  ctx.fillStyle="#141422";
  ctx.fillRect(0,0,1080,1440);
  if(!title) return;
  ctx.fillStyle="#ee8e36";
  ctx.textAlign="center";
  ctx.fillRect(50,522,980,4);
  ctx.fillRect(50,622,980,4);
  ctx.font='36px Arial';
  ctx.fillText(title,540,564);
  ctx.fillText(base,540,608);
  ctx.font='32px Arial';
  ctx.fillStyle="#eeeeff";
  ctx.fillText("Требуется: Уровень 26",540,693);
  ctx.fillStyle="#bdbdfd";
  ctx.fillText(stat,540,780);
};
window.options=[];
Object.defineProperty(navigator,'mediaDevices',{value:{
  getUserMedia:async opts=>{
    options.push(opts);
    if(window.blocked) throw new DOMException("test","NotAllowedError");
    paint("Вечная искра","Кристальный фокус","+22% к сопротивлению молнии");
    window.camera=source.captureStream(10);
    setInterval(()=>ctx.fillRect(0,0,1,1),100);
    return camera;
  }
}});
"""


def trade_query(page, selector, league="Conquerors of Wraeclast"):
    page.wait_for_function(
        "(s) => document.querySelector(s)?.href.includes('/H4s')",
        arg=selector,
    )
    link = urlsplit(page.get_attribute(selector, "href"))
    assert link.scheme == "https" and link.hostname == "pathofexile2.com"
    path, payload = link.path.rsplit("/", 1)
    assert unquote(path) == "/trade/search/poe2/" + league
    assert not link.query
    return json.loads(gzip.decompress(base64.urlsafe_b64decode(payload + "===")))


def check_comparison(t):
    # A few missed frames must not close properties or collapse the result.
    t.evaluate("""() => {
        scanStats.querySelector("details").open = true;
        window.flashes = 0;
        window.observeLoss = new MutationObserver(() => {
          if (scanResult.hidden || scanOverlay.hidden || scanPrice.innerText !== '≈ 0,9 ex') flashes++;
        });
        observeLoss.observe(scanner, {subtree:true, attributes:true, childList:true});
        paint();
        setTimeout(()=>paint('Вечная искра','Кристальный фокус','+22% к сопротивлению молнии'), 320);
    }""")
    t.wait_for_timeout(730)
    assert t.evaluate(
        "observeLoss.disconnect(); flashes===0 && !!scanStats.querySelector('details[open]')"
    )
    t.click("#scanCompare")
    t.wait_for_selector("#scanMatches a")
    assert t.get_attribute("#scanPin", "aria-pressed") == "true"
    assert t.locator("#scanMatches a").count() == 3
    rows = t.inner_text("#scanMatches")
    assert "0,9 ex" in rows and "7 div" in rows and "95 объявл." in rows
    assert "Охотник" not in rows and "Headhunter" not in rows
    query = trade_query(t, "#scanOffers")
    assert query["type"] == "Crystal Focus" and query["name"] == "The Eternal Spark"
    assert query["filters"]["misc_filters"]["filters"]["corrupted"]["option"] == "false"
    assert trade_query(t, "#scanMatches a:first-of-type") == query
    assert (
        trade_query(t, "#scanMatches a:nth-of-type(2)")["type"]
        == "Runemastered Crystal Focus"
    )
    assert trade_query(t, "#scanMatches a:nth-of-type(3)")["name"] == "Apep's Supremacy"
    assert trade_query(t, "#scanSimilar")["stats"][0]["filters"] == [
        {"id": "pseudo.pseudo_total_lightning_resistance", "value": {"min": 22}}
    ]
    for width, height in ((320, 568), (844, 390), (390, 844)):
        t.set_viewport_size({"width": width, "height": height})
        assert t.evaluate("""scanMarketScroll.scrollWidth <= scanMarketScroll.clientWidth
          && scanContinue.getBoundingClientRect().bottom <= innerHeight""")
    t.evaluate("paint('Охотник за головами','Тяжёлый ремень','+55 к силе')")
    t.wait_for_timeout(650)
    assert t.evaluate(
        "camera.active && scanMarket.open && scanName.innerText==='Вечная искра'"
    )
    assert t.inner_text("#scanMatches") == rows
    t.click("#scanDismiss")
    assert t.get_attribute("#scanPin", "aria-pressed") == "true"
    t.click("#scanPin")


def check(browser, url, offline=False):
    if offline:
        return
    t = browser.new_page(viewport={"width": 390, "height": 844})
    t.set_default_timeout(16000)
    errors, requests = [], []
    t.on("pageerror", lambda e: errors.append(str(e)))
    t.on("request", lambda r: requests.append((r.method, r.url)))
    t.add_init_script(CAMERA)
    t.route(
        "**/prices/**",
        lambda route: route.fulfill(
            json=dict(
                checked=1798038000,
                primary="divine",
                rates=dict(exalted=300),
                lines=[
                    dict(
                        name="The Eternal Spark",
                        base="Runemastered Crystal Focus",
                        value=7,
                        listings=8,
                        corrupted=False,
                    ),
                    dict(
                        name="The Eternal Spark",
                        base="Crystal Focus",
                        value=0.003,
                        listings=95,
                        corrupted=False,
                    ),
                    dict(
                        name="Apep's Supremacy",
                        base="Voodoo Focus",
                        value=0.5,
                        listings=16,
                        corrupted=False,
                    ),
                    dict(
                        name="Headhunter",
                        base="Heavy Belt",
                        value=300,
                        listings=104,
                        corrupted=False,
                    ),
                ],
            )
        ),
    )
    t.goto(url)
    assert not t.evaluate("options.length")
    t.click("#scanTab")
    t.wait_for_function('scanStart.innerText==="Показать видео" || scanPrompt.hidden')
    if t.inner_text("#scanStart") == "Показать видео":
        t.click("#scanStart")
    assert t.evaluate(
        "options[0].audio===false && options[0].video.facingMode.ideal==='environment'"
    )
    try:
        t.wait_for_function("scanPrice.innerText.includes('0,9 ex')")
        # Tap as soon as the price appears, before the slower reader catches up.
        # The pending crop must still belong to the pinned item.
        t.click("#scanOverlay")
        t.evaluate("paint('Охотник за головами','Тяжёлый ремень','+55 к силе')")
        t.wait_for_function("scanStats.innerText.includes('22%')")
        t.wait_for_selector("#scanSimilar")
        assert "22%" in t.inner_text("#scanThresholds")
        assert "55" not in t.inner_text("#scanStats")
        t.evaluate(
            "paint('Вечная искра','Кристальный фокус','+22% к сопротивлению молнии')"
        )
        t.wait_for_timeout(200)
        t.click("#scanContinue")
        assert "Вечная искра" in t.inner_text("#scanOverlay")
        assert t.evaluate("!scanVideo.paused && camera.active")
        check_comparison(t)
        t.wait_for_function(
            "scanOverlay.hidden || !scanPrice.innerText.includes('0,9 ex')", timeout=900
        )
        t.wait_for_function("scanPrice.innerText.includes('300 div')")
        assert "Охотник за головами" in t.inner_text("#scanOverlay")
        t.wait_for_function("scanStats.innerText.includes('55')")
        assert "22%" not in t.inner_text("#scanStats")
        assert t.evaluate("options.length===1 && camera.active")
        t.evaluate("paint()")
        t.wait_for_selector("#scanOverlay", state="hidden", timeout=4500)
        assert t.is_visible("#scanResult") and "300 div" in t.inner_text("#scanQuote")
        t.click("#scanCompare")
        t.wait_for_selector("#scanMatches a")
        t.evaluate("window.dispatchEvent(new Event('pagehide'))")
        assert t.evaluate("!camera.active && scanMarket.open && !scanResult.hidden")
        assert "Охотник за головами" in t.inner_text("#scanMatches")
        t.click("#scanDismiss")
        t.click("#treeTab")
        assert t.evaluate("camera.getTracks().every(t=>t.readyState==='ended')")
        t.evaluate("window.blocked=true")
        t.click("#scanTab")
        t.wait_for_function("scanStatus.innerText.includes('Разрешите камеру')")
        t.click("#scanEdit summary")
        t.fill("#scanText", "The Eternal Spark\nRuneforged Crystal Focus")
        t.click("#scanCheck")
        assert "Уточните" in t.text_content("#scanPrice")
        t.click("#scanEdit summary")
        t.fill("#scanText", "Вечная искра\nРунномастерский кристальный фокус")
        t.click("#scanCheck")
        t.wait_for_function("scanPrice.textContent.includes('7 div')")
        assert trade_query(t, "#scanTrade")["type"] == "Runemastered Crystal Focus"
        t.click("#scanEdit summary")
        t.fill(
            "#scanText",
            "Кристальный фокус\n+38 к силе\nТребуется уровень 35\nОсквернено",
        )
        t.click("#scanCheck")
        t.click("#scanRelated")
        query = trade_query(t, "#scanSimilar")
        assert "name" not in query and query["type"] == "Crystal Focus"
        assert query["stats"][0]["filters"] == [
            {"id": "pseudo.pseudo_total_strength", "value": {"min": 38}}
        ]
        assert (
            query["filters"]["misc_filters"]["filters"]["corrupted"]["option"] == "true"
        )
        t.click("#scanDismiss")
        t.route("**/prices/Standard/**", lambda route: route.fulfill(status=503))
        t.select_option("#scanLeague", "Standard")
        t.click("#scanRelated")
        t.wait_for_function("scanMatches.innerText.includes('недоступны')")
        assert not t.locator("#scanMatches a").count()
        assert trade_query(t, "#scanOffers", "Standard")["type"] == "Crystal Focus"
        t.click("#scanDismiss")
        t.click("#scanLog summary")
        t.wait_for_function("scanEvents.innerText.includes('503')")
        assert "Вечная искра" not in t.evaluate(
            "JSON.stringify(ItemScanner.diagnostics())"
        )
        for width in (320, 375, 430, 768, 1024, 1280, 1440):
            t.set_viewport_size({"width": width, "height": 850})
            assert t.evaluate(
                "document.documentElement.scrollWidth<=innerWidth && scanner.scrollWidth<=scanner.clientWidth"
            ), width
        assert not errors, errors
        assert all(
            method == "GET" and link.startswith((url, "blob:" + url, "data:"))
            for method, link in requests
        ), requests[-4:]
        print("Live scanner, camera cleanup and price matching OK")
    except Exception:
        print(t.inner_text("#scanner"), t.input_value("#scanText"), errors)
        raise
    finally:
        t.close()


if __name__ == "__main__":
    run(check)
