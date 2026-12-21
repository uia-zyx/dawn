"""Companion follows a real flight and retains the floor in production HTML, offline."""
from pathlib import Path
import os
import shutil
from playwright.sync_api import sync_playwright

html = Path(__file__).resolve().parents[1] / "dist/index.html"
with sync_playwright() as api:
    browser = api.chromium.launch(executable_path=shutil.which("chromium"),
                                  args=["--enable-unsafe-swiftshader"])
    page = browser.new_page(offline=True, viewport={"width":960,"height":540})
    page.set_default_timeout(30000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on('console', lambda m: print(m.text[:180]) if m.type=='error' else None)
    page.route("http://localhost/", lambda r: r.fulfill(path=html,content_type="text/html"))
    page.add_init_script("""if(sessionStorage.fixture){localStorage.setItem("ds.save.2",sessionStorage.fixture);sessionStorage.removeItem("fixture")}""")
    page.goto("http://localhost/")
    page.evaluate("localStorage.setItem('ds.shadows','false')")
    key = page.keyboard.press
    def read():
        return page.evaluate("JSON.parse(localStorage.getItem('ds.save.2'))")
    def select():
        page.locator('#actions button').first.click()
    def load(s):
        page.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)", s)
        page.reload()
        page.get_by_text("ПРОДОЛЖИТЬ",exact=True).click()
        page.wait_for_selector('#hud')
    page.fill(".seed input","winter")
    page.click("#start")
    page.wait_for_selector("#film")
    page.get_by_role("heading",name="ЛЕСНОЙ БУНКЕР",exact=False).wait_for()
    key("Enter")
    page.wait_for_function("document.querySelector('#film h2').innerText.includes('СТАНЦИЯ')")
    page.get_by_role("button", name="Пауза", exact=True).click()
    page.get_by_role("button", name="Продолжить", exact=True).wait_for()
    key("ArrowLeft")
    page.get_by_role("heading", name="СЕВЕРОРЕЧЬЕ", exact=False).wait_for()
    key("ArrowRight")
    page.get_by_role("heading", name="СТАНЦИЯ", exact=False).wait_for()
    key("Escape")

    page.wait_for_timeout(250)
    key("Escape")
    fixture=read()
    fixture["zombies"]=[]
    site=fixture["waypoints"][2]
    fixture["player"].update(x=site["x"]-2.8,z=site["z"]+4.4)
    villager=fixture["people"][0]
    villager.update(x=site["x"]-2.8,z=site["z"]+5.25,floor=1,follow=True,hostile=False)
    load(fixture)
    page.wait_for_function("/ЛЕСТНИЦА|Гриша/.test(document.querySelector('#tip').innerText)")
    page.keyboard.down("w")
    page.wait_for_function("document.querySelector('#worldInfo').innerText.includes('Этаж 2')")
    page.keyboard.up("w")
    page.wait_for_function("document.querySelector('#tip').innerText.includes('Гриша')")
    if os.environ.get("DAWN_COMPANION_SHOT"):
        page.screenshot(path=os.environ["DAWN_COMPANION_SHOT"])
    key("e")
    page.get_by_text("Жди здесь",exact=True).click()
    snap=read()
    assert snap["people"][0]["floor"]==2 and not snap["people"][0]["follow"]
    load(snap)
    page.wait_for_function("document.querySelector('#tip').innerText.includes('Гриша')")
    key("e")
    page.get_by_text("За мной",exact=True).click()
    page.keyboard.down("s")
    page.wait_for_function("!document.querySelector('#worldInfo').innerText.includes('Этаж')")
    page.keyboard.up("s")
    page.wait_for_function("document.querySelector('#tip').innerText.includes('Гриша')")
    key("Escape")
    assert read()["floor"]==1 and read()["people"][0]["floor"]==1
    assert not errors,errors
    print("PASS companion ascends, talks upstairs, stays on save/reload and descends",flush=True)
    browser.close()
