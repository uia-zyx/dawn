"""Render real terrain under twilight and high on the remote story massif."""
from collections import Counter
from copy import deepcopy
from io import BytesIO
from pathlib import Path
import os
import shutil
from PIL import Image
from playwright.sync_api import sync_playwright
from episode_fixture import start_at_bus

bundle=(Path(__file__).resolve().parents[1]/"dist/index.html").read_bytes()
with sync_playwright() as api:
    browser=api.chromium.launch(executable_path=shutil.which("chromium"),
                               args=["--enable-unsafe-swiftshader"])
    page=browser.new_page(offline=True,viewport={"width":1200,"height":800})
    page.set_default_timeout(45000)
    errors=[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.route("http://localhost/",lambda r:r.fulfill(body=bundle,content_type="text/html"))
    page.add_init_script("""localStorage.setItem("ds.shadows","true");
        if(sessionStorage.fixture){localStorage.setItem("ds.save.2",JSON.stringify({...JSON.parse(sessionStorage.fixture),savedRevision:Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1}));
        sessionStorage.removeItem("fixture");}""")
    def load(s):
        page.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)",s)
        page.reload()
        page.get_by_text("ПРОДОЛЖИТЬ",exact=True).click()
        page.wait_for_selector("#hud")
    page.goto("http://localhost/")
    template=start_at_bus(page,"dawn",load)
    for name,x,z,hour,bearing in [
        ("Река на закате",-889.0,-995.0,18.3,None),
        ("Северный перевал",368184.5,-42153.5,15.4,"СНЕЖНЫЕ СКАЛЫ"),
    ]:
        s=deepcopy(template)
        s["player"].update(x=x,z=z,hp=100)
        s["zombies"]=[]
        s["weatherIndex"]=0
        s["weatherTime"]=999
        s["dayTime"]=hour
        load(s)
        page.wait_for_function("document.querySelector('#worldInfo')?.innerText.includes('X ')")
        if bearing:
            page.wait_for_function("s=>document.querySelector('#worldInfo')?.innerText.includes(s)",arg=bearing)
        page.wait_for_timeout(450)
        raw=page.screenshot()
        pixels=Image.open(BytesIO(raw)).convert("RGB").crop((330,180,840,610)).resize((100,100))
        colors=Counter(pixels.get_flattened_data())
        assert len(colors)>80 and colors.most_common(1)[0][1]<7500
        if os.environ.get("DAWN_VALLEY_SHOTS"):
            (Path(os.environ["DAWN_VALLEY_SHOTS"])/(name+".png")).write_bytes(raw)
        print("PASS actual world pixels",name)
    assert not errors,errors
    browser.close()
