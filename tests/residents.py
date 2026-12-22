"""Browser checks for local citizens, old follow flags, and reactions to infected."""
from copy import deepcopy
from math import floor, hypot
from pathlib import Path
import shutil
from playwright.sync_api import sync_playwright
from episode_fixture import start_at_bus

base=Path(__file__).resolve().parents[1]
html=base/"dist/index.html"
with sync_playwright() as api:
    browser=api.chromium.launch(executable_path=shutil.which("chromium"),
                                args=["--enable-unsafe-swiftshader"])
    page=browser.new_page(offline=True,viewport={"width":960,"height":540})
    page.add_init_script('localStorage.setItem("ds.walkDirection","world");')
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
    def npc(s,id):
        return next(v for v in s["people"] if v["id"]==id)
    def step(state):
        load(state)
        page.wait_for_timeout(1900)
        key("Escape")
        return saved()
    def person(id,x,z,**kw):
        return dict(id=id,x=x,z=z,angle=0,hp=100,step=0,hostile=False,follow=False,cooldown=0,**kw)
    page.goto("http://localhost/")
    baseline=start_at_bus(page,"dawn",load)
    sx,sz=-869,-994
    baseline["player"].update(x=sx,z=sz-6,car=-1)
    baseline["zombies"]=[]
    baseline["generated"]+=["pressure:%i:%i"%(i,j) for i in range(floor(sx/56)-3,floor(sx/56)+4)
                            for j in range(floor(sz/56)-3,floor(sz/56)+4)]
    baseline["people"]=[person(0,sx-30,sz-30),person(2,sx,sz)]
    legacy=deepcopy(baseline)
    npc(legacy,2)["follow"]=True
    load(legacy)
    page.keyboard.down("w")
    page.wait_for_timeout(1050)
    page.keyboard.up("w")
    key("Escape")
    fixed=saved()
    p=npc(fixed,2)
    assert not p["follow"] and not p.get("escort")
    assert hypot(p["x"]-sx,p["z"]-sz)<.25,p
    print("PASS legacy follow flag is ignored and working resident stays at their station",flush=True)
    threatened=deepcopy(baseline)
    infected=dict(x=sx,z=sz+3.1,angle=0,hp=29,step=0,flash=0,
                 speed=1.35,type="normal",radius=.39,attack=.8,kx=0,kz=0,
                 dead=False,settled=True)
    threatened["zombies"]=[infected]
    after=step(threatened)
    p=npc(after,2)
    assert hypot(p["x"]-sx,p["z"]-sz)>1 and p["z"]<sz-1,(p,after.get("zombies"))
    assert any(v["hp"]>0 for v in after["zombies"]),"civilian shouldn't automatically shoot"
    print("PASS civilian flees a nearby infected without attacking or joining the player",flush=True)
    defended=deepcopy(threatened)
    defended["people"]=[person(0,sx-30,sz-30),person(5,sx,sz)]
    after=step(defended)
    assert all(v["hp"]<=0 for v in after["zombies"]),after.get("zombies")
    assert not npc(after,5).get("escort")
    print("PASS independent guard protects a post",flush=True)
    guide=deepcopy(baseline)
    guide["people"]=[person(0,sx,sz)]
    guide["player"].update(x=sx,z=sz-1.6)
    load(guide)
    key("e")
    page.get_by_text("За мной",exact=True).click()
    opted=saved()
    assert npc(opted,0)["follow"] and npc(opted,0)["escort"]["until"]>opted["elapsed"]+135
    expired=deepcopy(opted)
    npc(expired,0)["escort"]["until"]=expired["elapsed"]+.25
    after=step(expired)
    assert not npc(after,0)["follow"] and not npc(after,0).get("escort")
    print("PASS guide follows only by agreement and returns after escort expires",flush=True)
    assert not errors,errors
    browser.close()
