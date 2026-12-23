"""Exercise real browser OCR with a changing synthetic camera and deterministic quotes."""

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
        t.wait_for_function("scanStats.innerText.includes('22%')")
        assert "Вечная искра" in t.inner_text("#scanOverlay")
        assert t.evaluate("!scanVideo.paused && camera.active")
        t.evaluate("paint('Охотник за головами','Тяжёлый ремень','+55 к силе')")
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
        t.click("#treeTab")
        assert t.evaluate("camera.getTracks().every(t=>t.readyState==='ended')")
        t.evaluate("window.blocked=true")
        t.click("#scanTab")
        t.wait_for_function("scanStatus.innerText.includes('Разрешите камеру')")
        t.click("#scanEdit summary")
        t.fill("#scanText", "The Eternal Spark\nRuneforged Crystal Focus")
        t.click("#scanCheck")
        assert "Уточните" in t.text_content("#scanPrice")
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
