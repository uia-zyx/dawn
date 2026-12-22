"""Offline production: drive a generated road beside a tall North Pass ridge."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from episode_fixture import raw_save
import math
import os
import shutil

html = Path(os.environ.get("DAWN_TEST_HTML", Path(__file__).resolve().parents[1] / "dist/index.html"))
shots = os.environ.get("DAWN_TERRAIN_SHOTS")
with sync_playwright() as api:
    browser = api.chromium.launch(executable_path=shutil.which("chromium"),
                                  args=["--enable-unsafe-swiftshader"])
    page = browser.new_page(offline=True, viewport={"width": 1080, "height": 740})
    page.set_default_timeout(30_000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.route("http://localhost/", lambda r: r.fulfill(path=html, content_type="text/html"))
    page.add_init_script("""localStorage.setItem('ds.shadows','false');
        if(sessionStorage.fixture){localStorage.setItem("ds.save.2",JSON.stringify({...JSON.parse(sessionStorage.fixture),savedRevision:Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1}));
        sessionStorage.removeItem('fixture')}""")

    def load(s):
        page.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)", s)
        page.reload()
        page.get_by_text("ПРОДОЛЖИТЬ", exact=True).click()
        page.wait_for_selector("#hud")

    def shoot(name):
        if shots:
            page.screenshot(path=Path(shots) / name)

    page.goto("http://localhost/")
    page.fill(".seed input", "dawn")
    page.click("#start")
    s = raw_save(page)
    s.pop("episode")
    x, z = 368172.395, -41943.017
    car = s["cars"][0]
    car.update(x=x, z=z, angle=math.pi / 2, speed=0, vx=0, vz=0)
    s["cars"], s["people"], s["zombies"] = [car], [], []
    s["player"].update(x=x, z=z, car=0)
    s["dayTime"], s["weatherIndex"] = 13, 0
    for px in range(math.floor(x / 56) - 3, math.floor(x / 56) + 4):
        for pz in range(math.floor(z / 56) - 3, math.floor(z / 56) + 4):
            s["generated"].append(f"pressure:{px}:{pz}")
    load(s)
    page.wait_for_selector("#carHealth")
    page.wait_for_function("document.querySelector('#worldInfo')?.innerText.includes('Северный перевал')")
    shoot("north-pass-before-drive.png")
    page.keyboard.down("w")
    try:
        # Past the next 32 m chunk line at x=368192.
        page.wait_for_function("Number(document.querySelector('#worldInfo')?.dataset.worldX)>=368195")
    finally:
        page.keyboard.up("w")
    shoot("north-pass-road.png")
    page.keyboard.press("Escape")
    after = raw_save(page)
    assert after["player"]["x"] > x + 20
    assert abs(after["player"]["z"] - z) < 3.5
    assert after["cars"][0]["hp"] >= s["cars"][0]["hp"] - .1
    assert not errors, errors
    s["player"].update(x=368184.5, z=-42153.5, car=-1)
    s["cars"]=[]
    load(s)
    page.wait_for_function("document.querySelector('#worldInfo')?.innerText.includes('СНЕЖНЫЕ СКАЛЫ')")
    shoot("north-pass-summit.png")
    assert not errors, errors
    print("PASS generated North Pass road crosses a streamed chunk at speed, without impact; summit stays snowy")
    browser.close()
