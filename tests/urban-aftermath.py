from copy import deepcopy
from io import BytesIO
from pathlib import Path
import os,shutil,re
from PIL import Image,ImageStat,ImageChops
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
    page.add_init_script("""localStorage.setItem("ds.shadows","true");if(sessionStorage.fixture){localStorage.setItem("ds.save.2",JSON.stringify({...JSON.parse(sessionStorage.fixture),savedRevision:Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1}));
        sessionStorage.removeItem("fixture");}""")
    page.goto("http://localhost/")
    page.fill(".seed input","dawn")
    page.click("#start")
    base=raw_save(page)
    frames={}
    tests=[
      ("peaceful",-216.,-116.25,False,"a"),
      ("aftermath",-216.,-116.25,True,"a"),
      ("avenue",-66.5,-70.85,True,"a"),
      ("town-east",2050.6,912.7,True,"d"),
      ("town-west",-2965.,3161.7,True,"a"),("roof-breach",-123,-102.,True,None)]
    for name,x,z,decay,key in tests:
        fixture=deepcopy(base)
        fixture["player"].update(x=x,z=z,car=-1,hp=100)
        fixture.update(cars=[],people=[],zombies=[],dayTime=14.1,weatherIndex=0,front=0,weatherTime=999)
        if decay:fixture.pop("episode",None)
        page.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)",fixture)
        page.reload()
        page.get_by_text("ПРОДОЛЖИТЬ",exact=True).click()
        page.wait_for_selector("#worldInfo")
        assert page.locator("#game").get_attribute("data-renderer")=="webgl"
        page.wait_for_timeout(450)
        raw=page.screenshot()
        pixels=Image.open(BytesIO(raw)).convert("RGB").crop((410,235,810,645))
        assert max(ImageStat.Stat(pixels).stddev)>9
        if os.environ.get("DAWN_CITY97_SHOTS"):
            (Path(os.environ["DAWN_CITY97_SHOTS"])/(name+".png")).write_bytes(raw)
        frames[name]=Image.open(BytesIO(raw)).convert("RGB").crop((180,175,1080,795))
        before=page.locator("#worldInfo").inner_text().splitlines()[-1]
        if key:
            page.keyboard.down(key)
            page.wait_for_timeout(2100)
            page.keyboard.up(key)
            assert before!=page.locator("#worldInfo").inner_text().splitlines()[-1],(name,before)
        print("PASS",name,before,flush=True)
    assert max(ImageStat.Stat(ImageChops.difference(frames["peaceful"],frames["aftermath"])).mean)>8
    assert max(ImageStat.Stat(ImageChops.difference(frames["town-east"],frames["town-west"])).mean)>10
    assert not errors,errors
    browser.close()
