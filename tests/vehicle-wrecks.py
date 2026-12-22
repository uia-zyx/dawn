"""Browser regression: the high-energy crash detaches a real wheel, not just a label."""
from copy import deepcopy
from pathlib import Path
import math
import os
import shutil
from playwright.sync_api import sync_playwright
from episode_fixture import start_at_bus

html=Path(__file__).resolve().parents[1]/"dist/index.html"
with sync_playwright() as api:
    browser=api.chromium.launch(executable_path=shutil.which("chromium"),
                                args=["--enable-unsafe-swiftshader"])
    page=browser.new_page(offline=True,viewport={"width":1000,"height":700})
    page.set_default_timeout(30000)
    errors=[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.route("http://localhost/",lambda r:r.fulfill(path=html,content_type="text/html"))
    page.add_init_script("""localStorage.setItem("ds.shadows","false");
        if(sessionStorage.fixture){localStorage.setItem("ds.save.2",JSON.stringify({...JSON.parse(sessionStorage.fixture),savedRevision:Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1}));
        sessionStorage.removeItem("fixture");}""")
    key=page.keyboard.press
    def saved():
        return page.evaluate("JSON.parse(localStorage.getItem('ds.save.2'))")
    def load(s):
        page.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)",s)
        page.reload()
        page.get_by_text("ПРОДОЛЖИТЬ",exact=True).click()
        page.wait_for_selector("#hud")
    def seat(template,x,z,angle,speed=0):
        s=deepcopy(template)
        s["cars"]=[deepcopy(s["cars"][0])]
        s["cars"][0].update(x=x,z=z,angle=angle,speed=speed,vx=math.sin(angle)*speed,vz=math.cos(angle)*speed)
        s["player"].update(x=x,z=z,car=0,angle=angle)
        s["zombies"]=[]
        s["settled"]=[]
        s["generated"]+=["pressure:%i:%i"%(i,j) for i in range(math.floor(x/56)-3,math.floor(x/56)+4)
                         for j in range(math.floor(z/56)-3,math.floor(z/56)+4)]
        return s
    def shot(name):
        out=os.environ.get("DAWN_WRECK_SHOTS")
        if out: page.screenshot(path=Path(out)/name)

    page.goto("http://localhost/")
    baseline=start_at_bus(page,"dawn",load)
    s=seat(baseline,-869,-1012,0,20)
    s["cars"][0]["panels"]={"front":.7,"rear":0,"left":0,"right":0}
    parked=deepcopy(s["cars"][0])
    parked.update(z=-1007,speed=0,vx=0,vz=0,color=0x6a87ad)
    s["cars"].append(parked)
    load(s)
    page.keyboard.down("w")
    page.locator("#message").get_by_text("АВТОМОБИЛЬ ГОРИТ",exact=False).wait_for()
    page.keyboard.up("w")
    page.wait_for_timeout(450)
    shot("Горящий кузов и свободное колесо.png")
    key("Escape")
    snapshot=saved()
    car=snapshot["cars"][0]
    assert car["wheelsLost"] and car["fire"]>0
    assert len(car["looseWheels"])==1
    tire=car["looseWheels"][0]
    assert math.hypot(car["x"]-tire["x"],car["z"]-tire["z"])>1.5
    assert tire["life"]<8
    load(snapshot)
    page.wait_for_timeout(300)
    key("Escape")
    assert saved()["cars"][0]["wheelsLost"]==car["wheelsLost"] and saved()["cars"][0]["fire"]>0
    print("PASS damaging impact sheds and moves a wheel, catches fire on land, and preserves both states")

    water=seat(baseline,-879,-924,math.pi/2)
    water["cars"][0].update(hp=0,fire=12,wreckKind="burned",waterlog=1,exploded=True)
    load(water)
    page.wait_for_timeout(700)
    shot("Затопленный кузов без пламени.png")
    key("Escape")
    wreck=saved()["cars"][0]
    assert wreck["fire"]==0 and wreck["wreckKind"]=="flooded",wreck
    assert not errors,errors
    print("PASS lake extinguishes the vehicle and selects flooded shell")
    browser.close()
