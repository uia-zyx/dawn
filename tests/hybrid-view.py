"""Render and walk authored districts using the real offline game."""
from copy import deepcopy
from pathlib import Path
import math
import os
import shutil
from playwright.sync_api import sync_playwright
from episode_fixture import raw_save
bundle=(Path(__file__).resolve().parents[1]/"dist/index.html").read_bytes()
with sync_playwright() as api:
    browser=api.chromium.launch(executable_path=shutil.which("chromium"),args=["--enable-unsafe-swiftshader"])
    page=browser.new_page(offline=True,viewport={"width":1280,"height":920})
    page.add_init_script('localStorage.setItem("ds.walkDirection","world");')
    page.set_default_timeout(45000)
    errors=[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.route("http://localhost/",lambda r:r.fulfill(body=bundle,content_type="text/html"))
    page.add_init_script("""if(sessionStorage.fixture){localStorage.setItem("ds.save.2",JSON.stringify({...JSON.parse(sessionStorage.fixture),savedRevision:Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1}));
        sessionStorage.removeItem("fixture");}""")
    page.goto("http://localhost/")
    page.fill(".seed input","dawn")
    page.click("#start")
    template=raw_save(page)
    for x,z,label in [(424,-199,"Старый рынок"),(-833,-200,"Сквер речников")]:
        s=deepcopy(template)
        s["episode"]["morning"]=True
        s["player"].update(x=x,z=z,hp=100,car=-1)
        s.update(dayTime=10.4,weatherTime=999,front=0)
        page.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)",s)
        page.reload()
        page.get_by_text("ПРОДОЛЖИТЬ",exact=True).click()
        page.wait_for_function("s=>document.querySelector('#worldInfo')?.innerText.includes(s)",arg=label)
        page.wait_for_timeout(350)
        assert page.locator("#game").get_attribute("data-renderer")=="webgl"
        shots=os.environ.get("DAWN_HYBRID_SHOTS")
        if shots:page.screenshot(path=str(Path(shots)/(label+".png")))
        page.keyboard.down("s")
        page.wait_for_function(r"z=>Number(document.querySelector('#worldInfo')?.innerText.match(/Z (-?\d+)/)?.[1])>=z",arg=z+2)
        page.keyboard.up("s")
        page.keyboard.press("Escape")
        actual=raw_save(page)
        assert actual["player"]["z"]>=z+1.5
        print("PASS authored place and walk",label,flush=True)
    assert not errors,errors
    browser.close()
