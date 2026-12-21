"""Top-down field rendering and three bunker populations in production HTML, offline."""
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

    from copy import deepcopy
    page.keyboard.press("Escape")
    save=read()
    save["seed"]="dawn"
    save["supplies"]["parts"]=2
    save["weatherIndex"]=0
    save["dayTime"]=17.25
    save["zombies"]=[]
    field=deepcopy(save)
    field["player"].update(x=39.5,z=24.2)
    load(field)
    page.wait_for_timeout(650)
    assert not page.locator("#controls").inner_text().endswith("вид сверху")
    key("b")
    assert not page.evaluate("document.documentElement.classList.contains('panorama')")
    if os.environ.get("DAWN_FIELD_SHOT"):
        page.screenshot(path=os.environ["DAWN_FIELD_SHOT"])
    print("PASS top-down field and no panorama", flush=True)
    # Six-tile bunker fixtures from the real world generated for seed dawn.
    for site in ({"x":-1000.5,"z":-148.5,"type":0},{"x":-1096.5,"z":-1152.5,"type":1},{"x":42.5,"z":-1280.5,"type":2}):
        fixture=deepcopy(save)
        fixture["player"].update(x=site["x"]-.5,z=site["z"]+1.6)
        fixture["dayTime"]=14.2
        load(fixture)
        page.wait_for_function("([x,z])=>JSON.parse(localStorage.getItem('ds.save.2')).generated.includes('bunker:'+x+':'+z)",arg=[site["x"],site["z"]])
        snapshot=read()
        if site["type"]==0:
            assert sum(p.get("bunker",False) for p in snapshot["people"])==2
            if os.environ.get("DAWN_BUNKER_SHOT"):
                page.screenshot(path=os.environ["DAWN_BUNKER_SHOT"])
            load(snapshot)
            page.wait_for_timeout(350)
            key("Escape")
            assert sum(p.get("bunker",False) for p in read()["people"])==2
        elif site["type"]==1:
            assert len(snapshot["zombies"])==3, snapshot["zombies"]
        else:
            assert not snapshot["zombies"] and not any(p.get("bunker",False) for p in snapshot["people"])
        print("PASS bunker population",site["type"],flush=True)
    assert not errors,errors
    browser.close()
