from episode_fixture import start_at_bus
"""Offline standalone regression: real controls, impacts, water, terrain edits."""
from copy import deepcopy
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright
import math
import os
import shutil

html=Path(__file__).resolve().parents[1]/"dist/index.html"
with sync_playwright() as api:
    browser=api.chromium.launch(executable_path=shutil.which("chromium"),
                                args=["--enable-unsafe-swiftshader"])
    page=browser.new_page(offline=True,viewport={"width":1080,"height":770})
    page.set_default_timeout(40000)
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
        c=s["cars"][0]
        c.update(x=x,z=z,angle=angle,speed=speed,vx=math.sin(angle)*speed,vz=math.cos(angle)*speed)
        s["player"].update(x=x,z=z,car=0,angle=angle)
        s["zombies"]=[]
        s["generated"]+=["pressure:%i:%i"%(i,j) for i in range(math.floor(x/56)-3,math.floor(x/56)+4)
                         for j in range(math.floor(z/56)-3,math.floor(z/56)+4)]
        return s
    def screenshot(label):
        loc=os.environ.get("DAWN_DRIVING_SHOTS")
        if loc:
            filename=Path(loc, label+".png")
            page.screenshot(path=filename)
            im=Image.open(filename).convert("RGB")
            assert len(im.crop((210,150,730,510)).getcolors(im.width*im.height))>100
    page.goto("http://localhost/")
    data=start_at_bus(page,"dawn",load)
    # Abutting two vehicles verifies directional, persistent damage without
    # relying on any randomly placed scenery prop.
    s=seat(data,-869.0,-1012.0,0,9.5)
    parked=deepcopy(s["cars"][0])
    parked.update(z=-1006.8,speed=0,vx=0,vz=0,color=0x6a87ad)
    s["cars"].append(parked)
    load(s)
    page.keyboard.down("w")
    page.get_by_text("КУЗОВ ДЕФОРМИРОВАН").wait_for()
    page.keyboard.up("w")
    key("Escape")
    crash=saved()
    assert crash["cars"][0]["panels"]["front"]>.15 and crash["cars"][0]["hp"]<160
    assert crash["cars"][1]["panels"]["rear"]>.05 and crash["cars"][1]["hp"]<160
    load(crash)
    page.get_by_text("КУЗОВ ДЕФОРМИРОВАН").wait_for()
    screenshot("Вмятины после столкновения")
    key("i")
    page.get_by_text("Починить кузов",exact=False).click()
    assert saved()["cars"][0]["panels"]["front"]<crash["cars"][0]["panels"]["front"]
    print("PASS collision dents both cars, persists and is reparable")
    s=seat(data,-901.3,-924.0,math.pi/2,7)
    load(s)
    page.keyboard.down("w")
    page.locator("#stats").get_by_text("В ВОДЕ",exact=False).wait_for()
    page.locator("#stats").get_by_text("ДВИГАТЕЛЬ ЗАЛИТ",exact=False).wait_for()
    page.keyboard.up("w")
    page.wait_for_timeout(650)
    screenshot("Машина застряла в озере")
    key("Escape")
    lake=saved()
    assert lake["cars"][0]["x"]>-897 and lake["cars"][0]["waterlog"]>=.87
    assert abs(lake["cars"][0]["speed"])<1
    load(lake)
    page.locator("#stats").get_by_text("ДВИГАТЕЛЬ ЗАЛИТ",exact=False).wait_for()
    key("e")
    page.wait_for_selector("#carHealth",state="hidden")
    print("PASS vehicle crosses shore, floods, remains stopped across save, driver can exit")
    s=seat(data,-906.0,-973.0,0)
    s["cars"][0]["bog"]={"sink":0,"release":0,"last":0}
    s["weatherIndex"]=1
    s["weatherTime"]=999
    s["groundWetness"]=.92
    load(s)
    page.keyboard.down("w")
    page.wait_for_timeout(12000)
    page.keyboard.up("w")
    key("Escape")
    mud=saved()
    assert mud["cars"][0]["bog"]["sink"]>.60
    assert mud["groundWetness"]>=.90
    assert mud["cars"][0]["mudCoat"]>.03
    assert len(mud["ruts"])>=2,mud["ruts"]
    assert max(r[1] for r in mud["ruts"])>=.08,mud["ruts"]
    load(mud)
    page.wait_for_timeout(420)
    screenshot("Колеевая грязь")
    key("Escape")
    assert saved()["ruts"]==mud["ruts"]
    assert saved()["groundWetness"]>=.9
    assert abs(saved()["cars"][0]["mudCoat"]-mud["cars"][0]["mudCoat"])<.05
    # The rain front can leave but saturated soil and deep tracks stay.
    dried=deepcopy(saved());dried["weatherIndex"]=0;dried["weatherTime"]=999
    load(dried)
    page.wait_for_timeout(800)
    key("Escape")
    assert .7<saved()["groundWetness"]<=dried["groundWetness"]
    assert not errors,errors
    print("PASS wheels excavate wet ground and ruts survive a reload")
    browser.close()
