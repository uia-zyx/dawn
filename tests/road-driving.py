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
    fixture=deepcopy(base)
    fixture.pop("episode",None)
    x,z,angle=-133.8,-75.7,math.pi/2
    fixture["player"].update(x=x,z=z,car=0,hp=100,angle=angle)
    fixture.update(people=[],zombies=[],dayTime=14.1,weatherIndex=0,front=0,weatherTime=999)
    assert fixture["cars"],"fixture needs a car"
    car=fixture["cars"][0];fixture["cars"]=[car]
    car.update(x=x,z=z,angle=angle,speed=2.0,vx=2.0,vz=0,hp=160,fuel=100)
    fixture["generated"]+=["pressure:%i:%i"%(i,j) for i in range(math.floor(x/56)-3,math.floor(x/56)+4)
        for j in range(math.floor(z/56)-3,math.floor(z/56)+4)]
    page.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)",fixture)
    page.reload()
    page.get_by_text("ПРОДОЛЖИТЬ",exact=True).click()
    page.wait_for_selector("#carHealth")
    page.keyboard.down("w")
    try:
        page.wait_for_timeout(5800)
        if os.environ.get("DAWN_ROAD98_SHOTS"): page.screenshot(path=str(Path(os.environ["DAWN_ROAD98_SHOTS"])/"driving.png"))
    finally:
        page.keyboard.up("w")
    page.keyboard.press("Escape")
    snapshot=raw_save(page)
    actual=snapshot["cars"][0]
    print("CAR",actual["x"],actual["z"],actual["speed"],flush=True)
    assert actual["x"]>x+2.25
    assert actual["speed"]>0
    print("PASS real car traverses damaged avenue",snapshot["cars"][0]["x"],snapshot["cars"][0]["speed"],flush=True)
    assert not errors,errors
    browser.close()
