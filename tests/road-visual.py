from copy import deepcopy
from io import BytesIO
from pathlib import Path
import math,os,shutil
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
      ("peaceful",-178.15,-74.52,False,"d"),
      ("ruptured",-178.15,-74.52,True,"d"),
      ("rough-junction",-21.36,-76.38,True,"d"),
      ("bridge",-101.0,-77.,True,"s"),("broken-shoulder",-130.,-74.4,True,"d")]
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
        page.wait_for_timeout(500)
        raw=page.screenshot()
        pixels=Image.open(BytesIO(raw)).convert("RGB").crop((410,235,810,645))
        assert max(ImageStat.Stat(pixels).stddev)>9
        if os.environ.get("DAWN_ROAD98_SHOTS"):
            target=Path(os.environ["DAWN_ROAD98_SHOTS"])/(name+".png")
            target.write_bytes(raw)
        frames[name]=Image.open(BytesIO(raw)).convert("RGB").crop((180,175,1080,795))
        before=page.locator("#worldInfo").evaluate("n=>[n.dataset.worldX,n.dataset.worldZ]")
        page.keyboard.down(key)
        try:
            page.wait_for_function(
                "([x,z])=>{const p=document.querySelector('#worldInfo')?.dataset;return p&&(p.worldX!==x||p.worldZ!==z)}",
                arg=before, timeout=30000)
        finally:
            page.keyboard.up(key)
        print("PASS",name,before,flush=True)
    dist=ImageStat.Stat(ImageChops.difference(frames["peaceful"],frames["ruptured"])).mean
    assert max(dist)>5,dist
    assert not errors,errors
    browser.close()
