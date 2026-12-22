"""Offline production: sit on real park furniture, rest, swing and safely exit."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from episode_fixture import raw_save
import math
import os
import shutil

html = Path(os.environ.get("DAWN_TEST_HTML", Path(__file__).resolve().parents[1] / "dist/index.html"))
shots = os.environ.get("DAWN_SEAT_SHOTS")

with sync_playwright() as api:
    browser = api.chromium.launch(executable_path=shutil.which("chromium"),
                                  args=["--enable-unsafe-swiftshader"])
    page = browser.new_page(offline=True, viewport={"width": 1080, "height": 740})
    page.add_init_script('localStorage.setItem("ds.walkDirection","world");')
    page.set_default_timeout(30_000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.route("http://localhost/", lambda r: r.fulfill(path=html, content_type="text/html"))
    page.add_init_script("""localStorage.setItem('ds.shadows','false');
        if(sessionStorage.fixture){localStorage.setItem("ds.save.2",JSON.stringify({...JSON.parse(sessionStorage.fixture),savedRevision:Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1}));
        sessionStorage.removeItem('fixture')}""")

    def tip(text):
        page.wait_for_function("s=>document.querySelector('#tip')?.innerText.includes(s)", arg=text)

    def shot(name):
        if shots:
            page.screenshot(path=Path(shots) / name)

    def load(s, x, z):
        s["floor"], s["lift"] = 1, 0
        s["player"].update(x=x, z=z, car=-1, stamina=10)
        s["vitals"]["rest"] = 41
        page.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)", s)
        page.reload()
        page.get_by_text("ПРОДОЛЖИТЬ", exact=True).click()
        page.wait_for_selector("#hud")

    page.goto("http://localhost/")
    page.fill(".seed input", "dawn")
    page.click("#start")
    s = raw_save(page)
    key = page.keyboard.press
    # Authored garden in the city south district.
    load(s, -105, 861.25)
    tip("Сесть на скамейку")
    key("e")
    tip("Отдых")
    shot("dawn-seated-bench.png")
    page.wait_for_timeout(1500)
    key("e")
    tip("Сесть на скамейку")
    key("Escape")
    after = raw_save(page)
    assert after["vitals"]["rest"] > 41
    assert math.hypot(after["player"]["x"] + 105, after["player"]["z"] - 861.25) < .02
    print("PASS bench rest and exact collision-safe exit", flush=True)

    load(s, -104, 865.35)
    tip("Сесть на качели")
    key("e")
    tip("Раскачаться")
    page.keyboard.down("Space")
    page.wait_for_timeout(900)
    shot("dawn-seated-swing.png")
    page.wait_for_timeout(900)
    shot("dawn-seated-swing-return.png")
    page.keyboard.up("Space")
    tip("Встать")
    key("e")
    tip("Сесть на качели")
    key("Escape")
    after = raw_save(page)
    assert math.hypot(after["player"]["x"] + 104, after["player"]["z"] - 865.35) < .02

    key("Escape")
    key("e")
    tip("Раскачаться")
    page.keyboard.down("s")
    page.wait_for_function("!document.querySelector('#tip')?.innerText.includes('Раскачаться')")
    page.keyboard.up("s")
    assert not errors, errors
    print("PASS swing pump, E exit, and movement-triggered dismount", flush=True)
    browser.close()
