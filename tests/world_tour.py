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
    for name,x,z,shot in (
        ("БОЛОТО",-35,-28,"DAWN_MARSH_SHOT"),
        ("СНЕЖНЫЕ СКАЛЫ",-518,-224,"DAWN_SNOW_SHOT"),
    ):
        fixture=deepcopy(save)
        fixture["player"].update(x=x,z=z)
        fixture["dayTime"]=13.4
        load(fixture)
        page.wait_for_function(
            "name=>document.querySelector('#worldInfo').textContent.includes(name)",arg=name)
        if os.environ.get(shot):
            page.wait_for_timeout(550)
            page.screenshot(path=os.environ[shot])
        print("PASS biome",name,flush=True)
    grass=deepcopy(save)
    grass["player"].update(x=-35,z=-28)
    grass["dayTime"]=13.45
    grass["supplies"]["wood"]=3
    load(grass)
    page.keyboard.down("d")
    page.wait_for_timeout(1050)
    page.keyboard.up("d")
    key("Escape")
    assert any(k.startswith("grass-flat:") for k in read()["collected"])
    key("Escape")
    page.mouse.move(300,360)
    page.wait_for_timeout(350)
    key("l")
    page.wait_for_function("document.querySelector('#message').textContent.includes('Трава горит')")
    burned=read()
    assert burned["supplies"]["wood"]==2
    assert any(f.get("brush") for f in burned["fires"])
    assert any(k.startswith("grass-ash:") for k in burned["collected"])
    if os.environ.get("DAWN_GRASS_ACTION_SHOT"):
        page.wait_for_timeout(800)
        page.screenshot(path=os.environ["DAWN_GRASS_ACTION_SHOT"])
    burned["elapsed"]+=10
    load(burned)
    page.wait_for_timeout(500)
    key("Escape")
    assert set(k for k in burned["collected"] if k.startswith("grass")) <= set(read()["collected"])
    assert not any(f.get("brush") for f in read()["fires"])
    print("PASS footsteps flatten grass, local burn, expiry and reload persistence",flush=True)
    camp=deepcopy(save)
    camp["player"].update(x=-909.5,z=720.5)
    camp["dayTime"]=16.2
    load(camp)
    page.wait_for_function("JSON.parse(localStorage.getItem('ds.save.2')).generated.includes('village-camp:-1,1')")
    snap=read()
    assert sum(p.get("camp",False) for p in snap["people"])==2 and snap["fires"]
    if os.environ.get("DAWN_VILLAGE_SHOT"):
        page.wait_for_timeout(500)
        page.screenshot(path=os.environ["DAWN_VILLAGE_SHOT"])
    load(snap)
    key("Escape")
    assert sum(p.get("camp",False) for p in read()["people"])==2
    print("PASS village camp, fire and visitors persist",flush=True)
    zone=deepcopy(save)
    zone["generated"]=[]
    zone["zombies"]=[]
    zone["resting"]=[]
    zone["player"].update(x=196,z=-84)
    zone["waveTime"]=900
    zone["spawnTime"]=0
    load(zone)
    page.wait_for_function("document.querySelector('#kills').textContent.includes('ОЧАГ')")
    page.wait_for_timeout(550)
    key("Escape")
    observed=read()
    alive=[z for z in observed["zombies"] if z.get("settled") and z["hp"]>0]
    assert len(alive)>=5 and "pressure:3:-2" in observed["generated"], observed["zombies"]
    assert observed["wave"]==zone["wave"] and "ВОЛНА" not in page.locator("#kills").text_content()
    for z in observed["zombies"]:
        if z.get("settled"):
            z.update(hp=0,dead=True,fallenAt=0)
    load(observed)
    page.wait_for_timeout(800)
    key("Escape")
    assert not [z for z in read()["zombies"] if z.get("settled") and z["hp"]>0]
    print("PASS fixed pressure zone and no respawn after clearing/reload",flush=True)
    assert not errors,errors
    browser.close()
