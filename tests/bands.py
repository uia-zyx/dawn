"""Offline gameplay regression for band negotiation, saved passage and combat."""
from copy import deepcopy
from math import floor
import os
from pathlib import Path
import shutil
from playwright.sync_api import sync_playwright
from episode_fixture import raw_save

base=Path(__file__).resolve().parents[1]
html=Path(os.environ.get("DAWN_TEST_HTML",base/"dist/index.html"))
with sync_playwright() as api:
    browser=api.chromium.launch(executable_path=os.environ.get("DAWN_CHROMIUM",shutil.which("chromium")),
                                args=["--enable-unsafe-swiftshader"])
    page=browser.new_page(offline=True,viewport={"width":960,"height":540})
    page.set_default_timeout(30000)
    errors=[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.route("http://localhost/",lambda r:r.fulfill(path=html,content_type="text/html"))
    page.add_init_script("""localStorage.setItem("ds.shadows","false");
        if(sessionStorage.fixture){localStorage.setItem("ds.save.2",JSON.stringify({...JSON.parse(sessionStorage.fixture),savedRevision:Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1}));
        sessionStorage.removeItem("fixture");}""")
    page.goto("http://localhost/")
    page.fill(".seed input","dawn")
    page.click("#start")
    baseline=raw_save(page)
    assert baseline.get("episode",{}).get("step")==0 and not any(
        p.get("dwelling",{}).get("kind")=="outlaws" for p in baseline["people"])
    baseline.pop("episode",None)
    baseline["zombies"]=[]
    baseline["cars"]=[]
    band="trail-camp:2:3:1"
    x,z=2140.5,3673.5
    def load(s):
        page.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)",s)
        page.reload()
        page.get_by_text("ПРОДОЛЖИТЬ",exact=True).click()
        page.wait_for_selector("#hud")
    baseline["generated"] += [band]+[
        "pressure:%i:%i"%(i,j)
        for i in range(floor(x/56)-3,floor(x/56)+4)
        for j in range(floor(z/56)-3,floor(z/56)+4)]
    baseline["supplies"].update(food=4,water=4)
    baseline["player"].update(x=x,z=z-3.1,car=-1)
    baseline["people"]=[
        dict(id=6000000009+i,x=x+dx,z=z+dz,angle=0,hp=100,step=0,
             hostile=False,follow=False,cooldown=0,camp=True,
             station=dict(x=x+dx,z=z+dz,floor=1),
             dwelling=dict(kind="outlaws",x=x,z=z,id=band,seated=False))
        for i,(dx,dz) in enumerate([(0,-1.7),(-1.7,0),(1.7,0)])
    ]
    def button(name):return page.get_by_role("button",name=name,exact=True)
    load(baseline)
    page.keyboard.press("e")
    button("Спросить о безопасном пути").click()
    page.get_by_text(r"По сухому краю низины",exact=False).or_(
        page.get_by_text(r"Обойти заставу можно",exact=False)).wait_for()
    page.get_by_role("button",name="Договориться о проходе",exact=False).click()
    button("Продолжить путь").click()
    agreed=raw_save(page)
    assert "safe-passage:"+band in agreed["collected"]
    assert sum(agreed["supplies"][k] for k in ("food","water"))==7
    load(agreed)
    page.keyboard.press("e")
    button("Продолжить путь").click()
    print("PASS spoken directions, ration/water agreement and saved passage",flush=True)
    danger=deepcopy(baseline)
    danger["player"].update(hp=11)
    load(danger)
    page.keyboard.press("e")
    button("Пригрозить").click()
    warned=raw_save(page)
    assert "band-warning:"+band in warned["collected"]
    assert not any(p["hostile"] for p in warned["people"])
    button("Снова угрожать").click()
    hostile=raw_save(page)
    assert "band-anger:"+band in hostile["collected"]
    assert all(p["hostile"] for p in hostile["people"] if p.get("camp"))
    page.get_by_text("ВЫ ПОГИБЛИ",exact=False).or_(
        page.get_by_text("Экспедиция прервана",exact=False)).or_(
        page.get_by_role("button",name="Заново",exact=False)).wait_for()
    print("PASS warning does not attack; repeated threat turns entire band hostile and can kill",flush=True)
    assert not errors,errors
    browser.close()
