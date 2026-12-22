"""A live, controllable dacha drive; not a marker or collision cutscene fixture."""
from math import hypot
from pathlib import Path
import os
import shutil
from playwright.sync_api import sync_playwright
from episode_fixture import raw_save

html=Path(os.environ.get("DAWN_TEST_HTML",Path(__file__).resolve().parents[1]/"dist/index.html"))
shots=os.environ.get("DAWN_DACHA_SHOTS")
with sync_playwright() as api:
    browser=api.chromium.launch(executable_path=shutil.which("chromium"),args=["--enable-unsafe-swiftshader"])
    page=browser.new_page(offline=True,viewport={"width":1100,"height":700})
    page.set_default_timeout(50000)
    errors=[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.on("console",lambda m: errors.append(m.text) if m.type=="error" else None)
    page.route("http://localhost/",lambda r:r.fulfill(path=html,content_type="text/html"))
    page.add_init_script("""localStorage.setItem("ds.shadows","false");
        if(sessionStorage.fixture){localStorage.setItem("ds.save.2",JSON.stringify({...JSON.parse(sessionStorage.fixture),savedRevision:Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1}));
        sessionStorage.removeItem("fixture");}""")
    def load(s):
        page.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)",s)
        page.reload()
        page.get_by_text("ПРОДОЛЖИТЬ",exact=True).click()
        page.wait_for_selector("#hud")
    page.goto("http://localhost/")
    page.fill(".seed input","dawn")
    page.click("#start")
    legacy=raw_save(page)
    legacy["episode"]["step"]=1
    legacy["dayTime"]=17.9
    legacy["player"].update(legacy["episodeWaypoints"][1],car=-1)
    load(legacy)
    page.keyboard.press("q")
    page.wait_for_timeout(450)
    assert not page.locator("#film").count()
    page.keyboard.press("Escape")
    parked=raw_save(page)
    page.keyboard.press("Escape")
    assert parked["episode"]["step"]==1 and not parked["zombies"]
    assert sum(c.get("episodeRole")=="dacha" for c in parked["cars"])==1
    page.keyboard.press("e")
    page.locator("#carHealth").wait_for()
    mounted=raw_save(page)
    assert mounted["cars"][mounted["player"]["car"]]["episodeRole"]=="dacha"
    page.wait_for_timeout(550)
    assert not page.locator("#film").count()
    page.keyboard.down("w")
    try:
        # Wait for measured movement, not a fixed wall-clock duration: a
        # software WebGL browser or concurrent test can run under 25 FPS.
        page.wait_for_function(r"""p=>{const t=document.querySelector('#worldInfo')?.innerText||'';
          const a=t.match(/X (-?\d+)[\s　]+Z (-?\d+)/);
          return a && Math.hypot(Number(a[1])-p.x,Number(a[2])-p.z)>2.5;
        }""",arg=mounted["player"],timeout=30000)
    finally:
        page.keyboard.up("w")
    page.keyboard.press("Escape")
    traveled=raw_save(page)
    assert hypot(traveled["player"]["x"]-mounted["player"]["x"],traveled["player"]["z"]-mounted["player"]["z"])>1
    assert traveled["episode"]["step"]==1 and not traveled["zombies"]
    load(traveled)
    page.locator("#carHealth").wait_for()
    if shots: page.screenshot(path=str(Path(shots)/"dacha-driving.png"))
    page.keyboard.down("w")
    try:
        page.wait_for_function("""JSON.parse(localStorage.getItem('ds.save.2')).cars.some(
             car=>car.episodeRole==='cross-traffic')""",timeout=55000)
        before_or_at_impact=raw_save(page)
        if "driveImpact" not in before_or_at_impact["episode"]:
            assert before_or_at_impact["episode"]["step"]==1
            assert not page.locator("#film").count()
            if shots: page.screenshot(path=str(Path(shots)/"dacha-cross-traffic.png"))
        page.get_by_role("heading",name="ДВА МЕСЯЦА",exact=False).wait_for(timeout=55000)
    finally:
        page.keyboard.up("w")
    camp=raw_save(page)
    assert camp["episode"]["step"]==2 and camp["player"]["car"]==-1
    cars={c.get("episodeRole"):c for c in camp["cars"] if c.get("episodeRole")}
    assert set(cars)=={"dacha","cross-traffic"}
    assert cars["dacha"]["hp"]<cars["dacha"]["maxHp"]
    assert cars["cross-traffic"]["hp"]<cars["cross-traffic"]["maxHp"]
    assert "в твою машину врезался фургон" in page.locator("#film p").inner_text()
    page.keyboard.press("Escape")
    page.wait_for_function("document.querySelector('#wave').innerText.includes('Лазарет лагеря')")
    assert not errors,errors
    print("PASS E, manual drive with save/reload, cross-traffic body contact, and medical camp")
    browser.close()
