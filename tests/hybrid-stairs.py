"""Regression: the hand-authored hospital interior doesn't block its stairs."""
from pathlib import Path
import os,shutil
from playwright.sync_api import sync_playwright
from episode_fixture import raw_save
bundle=(Path(__file__).resolve().parents[1]/"dist/index.html").read_bytes()
with sync_playwright() as api:
    browser=api.chromium.launch(executable_path=shutil.which("chromium"),args=["--enable-unsafe-swiftshader"])
    page=browser.new_page(offline=True,viewport={"width":960,"height":540})
    page.add_init_script('localStorage.setItem("ds.walkDirection","world");')
    page.set_default_timeout(30000)
    page.route("http://localhost/",lambda r:r.fulfill(body=bundle,content_type="text/html"))
    page.add_init_script("""localStorage.setItem("ds.shadows","false");
        if(sessionStorage.fixture){localStorage.setItem("ds.save.2",JSON.stringify({...JSON.parse(sessionStorage.fixture),savedRevision:Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1}));
        sessionStorage.removeItem("fixture");}""")
    page.goto("http://localhost/")
    page.fill(".seed input","winter")
    page.click("#start")
    s=raw_save(page)
    s.pop("episode",None)
    site=s["waypoints"][2]
    s["player"].update(x=site["x"]-2.8,z=site["z"]+4.4,hp=100,car=-1)
    s["floor"]=1;s["lift"]=0;s["people"]=[];s["zombies"]=[]
    page.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)",s)
    page.reload()
    page.get_by_text("ПРОДОЛЖИТЬ",exact=True).click()
    page.wait_for_function("document.querySelector('#tip').innerText.includes('ЛЕСТНИЦА')")
    page.keyboard.down("w")
    page.wait_for_function("document.querySelector('#worldInfo').innerText.includes('Этаж 2')")
    page.keyboard.up("w")
    page.keyboard.press("Escape")
    assert raw_save(page)["floor"]==2
    print("PASS authored hospital no longer blocks the staircase",flush=True)
    browser.close()
