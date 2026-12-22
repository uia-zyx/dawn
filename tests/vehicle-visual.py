"""Actual offline rendering of distinct body silhouettes and damaged vehicles."""
from copy import deepcopy
from math import pi
from pathlib import Path
import os,shutil
from playwright.sync_api import sync_playwright
from episode_fixture import raw_save
bundle=Path(os.environ.get("DAWN_TEST_BUILD",Path(__file__).resolve().parents[1]/"dist/index.html"))
shots=Path(os.environ["DAWN_VEHICLE_SHOTS"]) if os.environ.get("DAWN_VEHICLE_SHOTS") else None
with sync_playwright() as api:
    browser=api.chromium.launch(executable_path=shutil.which("chromium"),args=["--enable-unsafe-swiftshader"])
    page=browser.new_page(offline=True,viewport={"width":1280,"height":920})
    page.set_default_timeout(60000)
    errors=[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.route("http://localhost/",lambda r:r.fulfill(path=bundle,content_type="text/html"))
    page.add_init_script("""localStorage.setItem("ds.shadows","true");localStorage.setItem("ds.quality","medium");if(sessionStorage.fixture){localStorage.setItem("ds.save.2",JSON.stringify({...JSON.parse(sessionStorage.fixture),savedRevision:Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1}));sessionStorage.removeItem("fixture");}""")
    page.goto("http://localhost/")
    page.fill(".seed input","dawn")
    page.click("#start")
    base=raw_save(page)
    def load(fixture):
        page.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)",fixture)
        page.reload()
        page.get_by_text("ПРОДОЛЖИТЬ",exact=True).click()
        page.wait_for_selector("#worldInfo")
        page.wait_for_timeout(1200)
        assert page.locator("#game").get_attribute("data-renderer")=="webgl"
    fixture=deepcopy(base)
    fixture.pop("episode",None)
    x,z=-143.,-76.
    fixture["player"].update(x=x,z=z-3.1,car=-1,hp=100)
    fixture.update(people=[],zombies=[],dayTime=14.1,weatherIndex=0,front=0,weatherTime=999)
    fixture["generated"]+=["pressure:%i:%i"%(i,j) for i in range(-6,2) for j in range(-5,3)]
    template=fixture["cars"][0]
    fixture["cars"]=[]
    for i,(style,color) in enumerate([("sedan",0x6da293),("pickup",0xbc6c3e),("van",0xd3c5a5)]):
        car=deepcopy(template)
        car.update(x=x+(i-1)*6.8,z=z,angle=pi/2,style=style,color=color,speed=0,vx=0,vz=0,hp=160,fuel=70)
        fixture["cars"].append(car)
    load(fixture)
    if shots:
        page.screenshot(path=str(shots/"classes.png"))
        page.locator("#game").dispatch_event("wheel",{"deltaY":-650})
        page.wait_for_timeout(450)
        page.screenshot(path=str(shots/"classes-close.png"))
    # Corrupted/damaged visuals are fed through normal persisted physics fields.
    damaged=deepcopy(fixture)
    damaged["cars"][0].update(hp=52,panels={"front":.87,"rear":.12,"left":.7,"right":.08},mudCoat=.82,wheelsLost=2,
        looseWheels=[{"x":x-6.1,"z":z-2.0,"height":.36,"vx":0,"vz":0,"vy":0,"angle":0,"spin":.1,"life":7,"slot":1}])
    damaged["cars"][1].update(hp=0,wreckKind="burned",panels={"front":.8,"rear":.62,"left":.65,"right":.65},wheelsLost=5)
    damaged["cars"][2].update(hp=94,panels={"front":.45,"rear":.57,"left":.43,"right":.09},mudCoat=.57)
    load(damaged)
    if shots: page.screenshot(path=str(shots/"wrecks.png"))
    state=raw_save(page)
    assert state["cars"][0]["wheelsLost"]==2
    assert state["cars"][1]["wreckKind"]=="burned"
    # Night driving with one headlamp left physically broken: real SpotLight,
    # no visible geometric beam added. Other vehicle remains in the world.
    night=deepcopy(damaged)
    night["player"].update(x=night["cars"][2]["x"],z=z,car=2,angle=pi/2)
    night["dayTime"]=23.2
    load(night)
    page.wait_for_selector("#carHealth")
    if shots: page.screenshot(path=str(shots/"night-single-headlight.png"))
    assert not errors,errors
    print("PASS actual WebGL class/damage/single-headlight fixtures, no errors",flush=True)
    browser.close()
