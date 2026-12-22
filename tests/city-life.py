"""Live Vite integration: people and drivers move in the peaceful city only."""
from pathlib import Path
import math
import os
import shutil
from playwright.sync_api import sync_playwright
from episode_fixture import raw_save

base=os.environ.get("DAWN_DEV","http://127.0.0.1:5186/")
with sync_playwright() as api:
    browser=api.chromium.launch(executable_path=shutil.which("chromium"),
                               args=["--enable-unsafe-swiftshader"])
    page=browser.new_page(viewport={"width":1280,"height":920})
    page.set_default_timeout(60000)
    errors=[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.add_init_script("""if(sessionStorage.fixture){localStorage.setItem("ds.save.2",JSON.stringify({...JSON.parse(sessionStorage.fixture),savedRevision:Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1}));
        sessionStorage.removeItem("fixture");}""")
    page.goto(base)
    page.fill(".seed input","dawn")
    page.click("#start")
    save=raw_save(page)
    def load(x,z,hour=11.6):
        save["player"].update(x=x,z=z,hp=100,car=-1)
        save.update(dayTime=hour,weatherTime=999,front=0)
        page.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)",save)
        page.reload()
        page.get_by_text("ПРОДОЛЖИТЬ",exact=True).click()
        page.wait_for_function("document.querySelector('#worldInfo')?.innerText.includes('X ')")
    def agents():
        return page.evaluate("""async()=>{const m=await import('/src/systems/cityLife.ts');
            const read=(a,tag)=>a.map(v=>[v.path.index,v[tag].x,v[tag].z]);
            return [read(m.cityDrivers,'car'),read(m.cityPedestrians,'person')]}""")
    load(101,-76)
    page.wait_for_function("""async()=>{const m=await import('/src/systems/cityLife.ts');
       return m.cityDrivers.length>=6&&m.cityPedestrians.length>=10}""")
    before=agents()
    page.wait_for_timeout(3300)
    after=agents()
    for a,b,lo in zip(before,after,[1.05,.36]):
        old={i:(x,z) for i,x,z in a}
        assert any(i in old and math.dist(old[i],(x,z))>lo for i,x,z in b)
    assert page.locator("#game").get_attribute("data-renderer")=="webgl"
    print("PASS moving traffic and pedestrians",*[len(a) for a in after])
    if os.environ.get("DAWN_LIVE_SHOTS"):
        for (x,z,shot) in [(101,-76,"Центр Североречья"),(51,-126,"Пешеходы у перекрёстка"),(-49,-26,"Городские кварталы")]:
            load(x,z,10.45)
            page.wait_for_timeout(1350)
            page.screenshot(path=str(Path(os.environ["DAWN_LIVE_SHOTS"])/(shot+".png")))
    save["episode"]["step"]=2
    load(101,-76)
    assert agents()==[[],[]]
    assert not errors,errors
    print("PASS peaceful traffic does not leak into the outbreak")
    browser.close()
