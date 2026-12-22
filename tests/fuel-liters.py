"""Production entry: fixed canister capacity, conservation, and real road drive."""
from copy import deepcopy
from math import hypot,pi
from pathlib import Path
import os,shutil
from playwright.sync_api import sync_playwright
from episode_fixture import raw_save
bundle=Path(os.environ.get("DAWN_TEST_BUILD",Path(__file__).resolve().parents[1]/"dist/index.html"))
with sync_playwright() as api:
    browser=api.chromium.launch(executable_path=shutil.which("chromium"),args=["--enable-unsafe-swiftshader"])
    page=browser.new_page(offline=True,viewport={"width":1280,"height":920})
    page.set_default_timeout(60000)
    errors=[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.route("http://localhost/",lambda r:r.fulfill(path=bundle,content_type="text/html"))
    page.add_init_script("""localStorage.setItem("ds.shadows","true");if(sessionStorage.fixture){localStorage.setItem("ds.save.2",JSON.stringify({...JSON.parse(sessionStorage.fixture),savedRevision:Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1}));sessionStorage.removeItem("fixture");}""")
    page.goto("http://localhost/")
    page.fill(".seed input","dawn")
    page.click("#start")
    base=raw_save(page)
    for i,(style,capacity) in enumerate([("sedan",48),("pickup",68),("van",76)]):
        fixture=deepcopy(base)
        fixture.pop("episode",None)
        x,z,angle=-133.8,-75.7,pi/2
        fixture["player"].update(x=x,z=z,car=0,hp=100,angle=angle)
        fixture.update(choices=[True]*13 if i==1 else [],people=[],zombies=[],dayTime=14.1,weatherIndex=0,front=0,weatherTime=999)
        fixture["supplies"]["fuel"]=1
        fixture["fuelStock"]=0
        car=fixture["cars"][0];fixture["cars"]=[car]
        car.update(x=x,z=z,angle=angle,style=style,speed=0,vx=0,vz=0,hp=160,fuel=0)
        fixture["generated"]+=["pressure:%i:%i"%(a,b) for a in range(-6,2) for b in range(-5,3)]
        page.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)",fixture)
        page.reload()
        page.get_by_text("ПРОДОЛЖИТЬ",exact=True).click()
        page.wait_for_selector("#carHealth")
        page.keyboard.press("y")
        page.wait_for_function("document.querySelector('#message')?.innerText.includes('Залито')")
        filled=raw_save(page)
        liters=filled["cars"][0]["fuel"]*capacity/100
        assert abs(liters-30)<.01,(style,liters)
        assert filled["supplies"]["fuel"]==0 and abs(filled["fuelStock"])<.001
        print("PASS fixed canister",style,liters,flush=True)
        if i==0:
            page.keyboard.press("e")
            page.wait_for_selector("#carHealth",state="hidden")
            page.keyboard.press("t")
            page.wait_for_function("document.querySelector('#message')?.innerText.includes('Слито')")
            drained=raw_save(page)
            assert abs(drained["fuelStock"]-10)<.001
            assert abs((drained["cars"][0]["fuel"]*capacity/100+drained["fuelStock"])-30)<.05
            page.keyboard.press("y")
            page.wait_for_function("document.querySelector('#message')?.innerText.includes('Залито')")
            refilled=raw_save(page)
            assert refilled["fuelStock"]<.001
            assert abs(refilled["cars"][0]["fuel"]*capacity/100-30)<.05
            page.keyboard.press("e")
            page.wait_for_selector("#carHealth")
            print("PASS drained/refilled ten liters, unchanged total",flush=True)
        page.keyboard.down("w")
        try:
            page.wait_for_timeout(5800)
            if os.environ.get("DAWN_FUEL_SHOTS"):
                page.screenshot(path=str(Path(os.environ["DAWN_FUEL_SHOTS"])/f"{style}.png"))
        finally:
            page.keyboard.up("w")
        page.keyboard.press("Escape")
        driven=raw_save(page)
        c=driven["cars"][0]
        distance=hypot(c["x"]-x,c["z"]-z)
        used=30-c["fuel"]*capacity/100
        assert distance>2,(style,distance,c)
        assert used>0 and used<.15,(style,used)
        assert driven["episode"] is None
        print("PASS road drive",style,"distance",round(distance,3),"liters used",round(used,5),flush=True)
    assert not errors,errors
    browser.close()
