from copy import deepcopy
from pathlib import Path
import os
import shutil
from playwright.sync_api import sync_playwright
from episode_fixture import start_at_bus, raw_save

bundle=Path(os.environ.get("DAWN_TEST_BUILD",Path(__file__).resolve().parents[1]/"dist/index.html"))
with sync_playwright() as api:
    browser=api.chromium.launch(executable_path=shutil.which("chromium"),args=["--enable-unsafe-swiftshader"])
    page=browser.new_page(offline=True,viewport={"width":1000,"height":680})
    page.add_init_script('localStorage.setItem("ds.walkDirection","world");')
    page.set_default_timeout(60000)
    errors=[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.route("http://localhost/",lambda r:r.fulfill(path=bundle,content_type="text/html"))
    page.add_init_script("""if(sessionStorage.fixture){localStorage.setItem("ds.save.2",JSON.stringify({...JSON.parse(sessionStorage.fixture),savedRevision:Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1}));
        sessionStorage.removeItem("fixture");}""")
    page.goto("http://localhost/")
    page.evaluate("localStorage.setItem('ds.shadows','false')")
    def load(s):
        page.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)",s)
        page.reload()
        page.get_by_text("ПРОДОЛЖИТЬ",exact=True).click()
        page.wait_for_selector("#worldInfo")
    base=start_at_bus(page,"dawn",load)
    for name,x,z,outs,ins in [
        ("shelter",2332.5,1163.5,29,25),
        ("factory",-1764.5,658.5,43,39),
    ]:
        fixture=deepcopy(base)
        fixture["player"].update(x=x,z=z+outs,car=-1,hp=100)
        fixture.update(cars=[],people=[],zombies=[],dayTime=13.0,weatherIndex=0,front=0,weatherTime=999)
        token=f"complex:{x}:{z}"
        load(fixture)
        assert page.locator("#game").get_attribute("data-renderer")=="webgl"
        assert token not in raw_save(page)["generated"]
        page.keyboard.down("w")
        try:
            page.wait_for_function("key=>JSON.parse(localStorage.getItem('ds.save.2')).generated.includes(key)",arg=token,timeout=20000)
        finally:
            page.keyboard.up("w")
        s=raw_save(page)
        assert s["player"]["z"] < z+outs, s["player"]
        if name=="shelter":
            b=f"bunker:{x}:{z}"
            page.wait_for_function("key=>JSON.parse(localStorage.getItem('ds.save.2')).generated.includes(key)",arg=b)
        # Reload within the explore area, and confirm discovery remains persisted.
        s["player"].update(x=x+(.2 if name=="shelter" else 6),z=z+(12 if name=="shelter" else -10))
        load(s)
        assert token in raw_save(page)["generated"]
        if os.environ.get("DAWN_COMPOUND_SHOTS"):
            page.wait_for_timeout(650)
            page.screenshot(path=str(Path(os.environ["DAWN_COMPOUND_SHOTS"])/(name+".png")))
        print("PASS",name,"discovered by walking, persisted on reload",s["player"]["x"],s["player"]["z"],flush=True)
    assert not errors,errors
    browser.close()
