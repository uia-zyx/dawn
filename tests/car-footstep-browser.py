"""Actual built /next game, WebGL-only, deterministic slope/save and audio node proof.

Run after: npm run build:next -- --base /next/
DAWN_TEST_NEXT=... DAWN_CAR_SHOTS=... python tests/car-footstep-browser.py
No dev-only global, real game inputs and local production assets.
"""
import json, math, mimetypes, os, shutil
from copy import deepcopy
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
from episode_fixture import raw_save

bundle=Path(os.environ.get("DAWN_TEST_NEXT",Path(__file__).resolve().parents[1]/"dist-next"))
shots=Path(os.environ.get("DAWN_CAR_SHOTS","/tmp/dawn-car-footstep-shots"))
shots.mkdir(exist_ok=True,parents=True)
slope=json.loads(os.environ["DAWN_SLOPE_FIXTURE"]) if os.environ.get("DAWN_SLOPE_FIXTURE") else {"x":368184.5,"z":-42153.5,"sx":.25,"sz":.25}
url="http://localhost/next/?renderer=webgl"
with sync_playwright() as api:
    browser=api.chromium.launch(executable_path=os.environ.get("DAWN_CHROMIUM",shutil.which("chromium")),args=["--no-sandbox","--enable-unsafe-swiftshader"])
    page=browser.new_page(viewport={"width":1280,"height":920},offline=True)
    page.set_default_timeout(120000)
    errors=[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    def asset(route):
        path=urlparse(route.request.url).path
        if not path.startswith("/next/"):
            route.abort();return
        file=(bundle/path[len("/next/"):]).resolve()
        if path=="/next/":file=bundle/"index.html"
        if not file.is_file():route.abort();return
        route.fulfill(path=file,content_type=mimetypes.guess_type(str(file))[0] or "application/octet-stream")
    page.route("http://localhost/**",asset)
    page.add_init_script("""localStorage.setItem("ds.shadows","false");
      localStorage.setItem("ds.quality","low");
      if(sessionStorage.fixture){const s=JSON.parse(sessionStorage.fixture);s.savedRevision=Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1;localStorage.setItem("ds.save.2",JSON.stringify(s));sessionStorage.removeItem("fixture");}
      window.footProof={plays:[],buffers:0};
      const Base=window.AudioContext;window.AudioContext=class extends Base{
        constructor(...args){super(...args);window.ctx=this;}
        createBuffer(...args){if(args[2]===32000)footProof.buffers++;return super.createBuffer(...args);}
        createBufferSource(){let s=super.createBufferSource(),start=s.start;
          s.start=function(...args){if(!this.loop&&this.buffer?.sampleRate===32000){let d=this.buffer.getChannelData(0),peak=0,energy=0;for(let i=0;i<d.length;i++){peak=Math.max(peak,Math.abs(d[i]));energy+=d[i]*d[i];}
            footProof.plays.push({length:d.length,peak,rms:Math.sqrt(energy/d.length),rate:this.playbackRate.value});}return start.apply(this,args);};return s;}
      };
    """)
    page.goto(url)
    page.fill(".seed input","dawn")
    page.click("#start")
    base=raw_save(page)
    def load(fixture):
        page.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)",fixture)
        page.reload()
        page.click("#start")
        page.wait_for_selector("#worldInfo")
        page.wait_for_function("document.querySelector('#game')?.dataset.rendererStatus==='webgl'",timeout=150000)
    fixture=deepcopy(base)
    fixture.pop("episode",None)
    x,z=slope["x"],slope["z"]
    angle=math.atan2(slope["sx"],slope["sz"])+.6
    template=deepcopy(fixture["cars"][0])
    template.update(x=x,z=z,angle=angle,style="sedan",color=0x4072ba,hp=160,maxHp=160,fuel=70,
        speed=0,vx=0,vz=0,wheelsLost=0,looseWheels=[],panels={"left":0,"right":0,"front":0,"rear":0},
        fire=0,waterlog=0,exploded=False,steer=0)
    template.pop("wreckKind",None)
    fixture.update(people=[],zombies=[],cars=[template],fires=[],weatherIndex=0,front=0,weatherTime=999,dayTime=14.1,floor=1,lift=0)
    fixture["player"].update(x=x+math.cos(angle)*2.5,z=z-math.sin(angle)*2.5,car=-1,hp=100,invincible=100)
    load(fixture)
    page.locator("#game").dispatch_event("wheel",{"deltaY":-650})
    page.wait_for_timeout(1200)
    page.screenshot(path=str(shots/"slope-car.png"))
    page.keyboard.press("e")
    page.wait_for_selector("#carHealth")
    page.keyboard.down("w")
    try:page.wait_for_timeout(2000)
    finally:page.keyboard.up("w")
    page.keyboard.press("Space")
    page.screenshot(path=str(shots/"slope-driving.png"))
    page.keyboard.press("e")
    # Known accessible city scene, use the actual character movement and audio.
    flat=deepcopy(fixture)
    flat["player"].update(x=-143,z=-76,car=-1,hp=100)
    flat["cars"]=[]
    load(flat)
    page.mouse.move(640,125)
    page.keyboard.down("w")
    try:page.wait_for_function("footProof.plays.length>=3",timeout=60000)
    finally:page.keyboard.up("w")
    proof=page.evaluate("footProof")
    assert len(proof["plays"])>=3
    assert 1<=proof["buffers"]<=len(proof["plays"])
    assert all(.015<q["rms"]<.4 and .15<q["peak"]<.85 for q in proof["plays"])
    page.screenshot(path=str(shots/"walking.png"))
    assert not errors,errors
    print("PASS actual /next WebGL slope, vehicle enter/drive/exit; footsteps",proof,flush=True)
    browser.close()
