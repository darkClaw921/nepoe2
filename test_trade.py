"""Browser integration with a local imitation of a trading page. No extensions or external traffic."""

import threading
from unittest.mock import patch
from playwright.sync_api import sync_playwright
from market import Market
import server


def setup(ctx):
    ctx.route(
        "**/*",
        lambda route: route.fulfill(
            content_type="text/html",
            body="""
    <button onclick="this.textContent='Stop Live Search';start()">Activate Live Search</button>
    <div class="resultset"><div class="row" data-id="one"><div class="item-popup item-popup--rare"><div class="item-popup__header-line">Emerald Ring</div><div data-field="ilvl">Item Level: 77</div><div>+57 to maximum Life</div></div><div class="price">12 <img alt="Exalted Orb"></div><a class="account-name">Test</a></div></div>
    <script>
    function start(){setTimeout(()=>{
        const a=document.querySelector('.row').cloneNode(true);
        a.dataset.id='two';a.querySelector('.price').firstChild.textContent='40';
        document.querySelector('.resultset').append(a)
    },2500)}
    </script>""",
        ),
    )


http = server.ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
host = "127.0.0.1:" + str(http.server_port)
monitor = Market(setup)
with patch.multiple(server, HOSTS={host}, market=monitor), sync_playwright() as p:
    threading.Thread(target=http.serve_forever, daemon=True).start()
    b = p.chromium.launch(channel="chrome")
    t = b.new_page()
    t.set_default_timeout(12000)
    errors = []
    t.on("pageerror", lambda e: errors.append(str(e)))
    t.goto("http://" + host + "/?tab=trade")
    t.click("#filters button[type=submit]")
    t.wait_for_selector(".lot")
    t.wait_for_selector("#signal.live")
    t.wait_for_function("document.querySelectorAll('.lot').length===2")
    t.select_option("[name=currency]", "exalted")
    t.fill("[name=max]", "20")
    t.select_option("[name=category]", "accessory.ring")
    t.fill("#mods input:first-child", "maximum life")
    t.fill("#mods input[type=number]", "55")
    assert t.locator(".lot").count() == 1
    t.click("#saveWatch")
    t.fill("dialog input", "Кольца")
    t.click("dialog .gold")
    t.fill("#mods input[type=number]", "60")
    assert not t.locator(".lot").count()
    t.click("button[type=reset]")
    t.wait_for_function("document.querySelectorAll('.lot').length===2")
    t.click("#watches button:first-child")
    assert t.locator(".lot").count() == 1
    t.click("#pauseMarket")
    t.get_by_text("Остановить", exact=True).click()
    t.wait_for_selector(".watchRow", state="detached")
    t.click("#pauseMarket")
    assert not t.locator(".lot").count()
    t.click("#treeTab")
    t.wait_for_function("visible.length>0")
    print(
        "OK: live DOM fixture, additions, filters, presets, reset, pause and disconnect"
    )
    assert not errors, errors
    b.close()
    http.shutdown()
    http.server_close()
    if monitor.worker:
        monitor.worker.join(timeout=5)
