"""Game-only throwable inventory, scorch material and reload regression."""
from pathlib import Path
import shutil
import os
from playwright.sync_api import sync_playwright
from episode_fixture import raw_save
bundle=(Path(__file__).resolve().parents[1]/"dist/index.html").read_bytes()
with sync_playwright() as api:
    browser=api.chromium.launch(executable_path=shutil.which("chromium"),args=["--enable-unsafe-swiftshader"])
    page=browser.new_page(offline=True,viewport={"width":1280,"height":920})
    page.set_default_timeout(45000)
    errors=[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.route("http://localhost/",lambda r:r.fulfill(body=bundle,content_type="text/html"))
    page.add_init_script("""if(sessionStorage.fixture){localStorage.setItem("ds.save.2",JSON.stringify({...JSON.parse(sessionStorage.fixture),savedRevision:Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1}));
        sessionStorage.removeItem("fixture");}""")
    page.goto("http://localhost/")
    page.fill(".seed input","dawn")
    page.click("#start")
    s=raw_save(page)
    s.pop("episode",None)
    s["player"].update(x=-881,z=-1075,hp=100,car=-1)
    s["supplies"]["molotov"]=2
    s["weatherIndex"]=0
    s["weatherTime"]=999
    s["dayTime"]=13.4
    s["floor"]=1;s["lift"]=0;s["people"]=[];s["zombies"]=[];s["fires"]=[]
    def load(s):
        page.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)",s)
        page.reload()
        page.get_by_text("ПРОДОЛЖИТЬ",exact=True).click()
        page.wait_for_function("document.querySelector('#worldInfo')?.innerText.includes('X -881')")
    load(s)
    page.mouse.move(900,460)
    page.keyboard.press("b")
    page.wait_for_function("document.querySelector('#message')?.innerText.includes('Коктейль брошен')")
    assert raw_save(page)["supplies"]["molotov"]==1
    page.wait_for_function("document.querySelector('#message')?.innerText.includes('трава обугливается')")
    initial=raw_save(page)
    first=[k for k in initial["collected"] if k.startswith("grass-ash:")]
    assert len(first)>=1
    page.wait_for_function("n=>JSON.parse(localStorage.getItem('ds.save.2')).collected.filter(x=>x.startsWith('grass-ash:')).length>n+4",arg=len(first))
    burned=raw_save(page)
    ash=[k for k in burned["collected"] if k.startswith("grass-ash:")]
    assert len(ash)>len(first)+4
    assert burned["fires"][0]["ignited"]
    if os.environ.get("DAWN_FIRE_SHOT"):
        page.screenshot(path=os.environ["DAWN_FIRE_SHOT"])
    if os.environ.get("DAWN_FIRE_GROWN_SHOT"):
        page.wait_for_function("n=>JSON.parse(localStorage.getItem('ds.save.2')).collected.filter(x=>x.startsWith('grass-ash:')).length>=n",arg=45)
        page.screenshot(path=os.environ["DAWN_FIRE_GROWN_SHOT"])
        burned=raw_save(page)
        ash=[k for k in burned["collected"] if k.startswith("grass-ash:")]
    load(burned)
    assert raw_save(page)["supplies"]["molotov"]==1
    assert set(ash)<=set(raw_save(page)["collected"])
    page.keyboard.press("Escape")
    assert set(ash)<=set(raw_save(page)["collected"])
    assert not errors,errors
    print("PASS abstract throwable, stock, scorched grass, save and reload",len(ash),flush=True)
    browser.close()
