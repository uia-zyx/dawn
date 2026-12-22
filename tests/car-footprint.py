"""Browser integration for on-foot vehicle collisions (Chromium + Playwright)."""
from copy import deepcopy
from math import floor, pi, hypot
import os
from pathlib import Path
import shutil
from playwright.sync_api import sync_playwright

html = Path(os.getenv("DAWN_COLLISION_HTML", Path(__file__).resolve().parents[1] / "dist/index.html"))
url = os.getenv("DAWN_COLLISION_URL")
x, z = -870.0, -1008.0
vehicle = dict(x=x, z=z, angle=pi/2, hp=160, maxHp=160, color=0xcc6644,
               speed=0, vx=0, vz=0, hitCD=0, fuel=100)
base = dict(layout=4, seed="dawn", choices=[], ending="", elapsed=180,
            dayTime=13.4, kills=0, wave=0, waveTime=0, weatherIndex=0, weatherTime=999,
            generated=[f"pressure:{i}:{j}" for i in range(floor(x/56)-3,floor(x/56)+4)
                       for j in range(floor(z/56)-3,floor(z/56)+4)],
            destroyed=[], collected=[], people=[], zombies=[], drops=[],
            weapons=[[12,None]]*6, currentWeapon=0,
            player=dict(x=x, z=z+2.6, angle=0, hp=100, step=0, stamina=100, meds=1, car=-1, invincible=30),
            cars=[vehicle])

with sync_playwright() as api:
    browser = api.chromium.launch(executable_path=shutil.which("chromium"),
                                  args=["--enable-unsafe-swiftshader"])
    page = browser.new_page(offline=not url, viewport={"width":960,"height":540})
    if not url:
        url = "http://localhost/"
        page.route(url, lambda route: route.fulfill(path=html,content_type="text/html"))
    page.add_init_script("""localStorage.setItem("ds.shadows","false");
        if(sessionStorage.fixture) localStorage.setItem("ds.save.2",JSON.stringify({...JSON.parse(sessionStorage.fixture),savedRevision:Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1}));""")
    page.goto(url)
    def load(fixture):
        page.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)", fixture)
        page.reload()
        page.get_by_text("ПРОДОЛЖИТЬ",exact=True).click()
        page.wait_for_selector("#hud")
    def saved_player():
        page.keyboard.press("Escape")
        return page.evaluate("JSON.parse(localStorage.getItem('ds.save.2')).player")
    def walk(key):
        page.keyboard.down(key)
        page.wait_for_timeout(1450)
        page.keyboard.up(key)
        return saved_player()

    for hp in [160, 0]:
        fixture=deepcopy(base)
        fixture["cars"][0]["hp"]=hp
        load(fixture)
        p=walk("w")
        assert z+1.33 <= p["z"] < z+2.4,p
    print("PASS on-foot player stops at side of parked car and wreck")
    inside=deepcopy(base)
    inside["player"]["z"]=z+.92
    load(inside)
    assert walk("s")["z"] > z+2.2
    print("PASS overlapping legacy saves can walk out")
    adjacent=deepcopy(base)
    adjacent["cars"][0]["angle"]=0
    adjacent["cars"].append(dict(vehicle,x=x+2.1,angle=0))
    adjacent["player"].update(z=z,car=0)
    load(adjacent)
    page.keyboard.press("e")
    page.wait_for_selector("#carHealth",state="hidden")
    p=saved_player()
    assert p["car"] == -1 and hypot(p["x"]-x,p["z"]-z)>1.35,p
    assert abs(p["x"]-(x+2.1))>=1.35 or abs(p["z"]-z)>2.43,p
    print("PASS exit leaves player outside adjacent vehicle")
    browser.close()
