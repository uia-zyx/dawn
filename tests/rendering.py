from episode_fixture import trigger_crash
"""Offline standalone visual regression, including delayed WebGL drawing."""
from collections import Counter
from copy import deepcopy
from io import BytesIO
from pathlib import Path
import math
import os
import shutil
from PIL import Image
from playwright.sync_api import sync_playwright

html = Path(__file__).resolve().parents[1] / "dist/index.html"
viewport={"width":1713,"height":1251}
def image(page,name=None):
    raw=page.screenshot()
    if name and os.environ.get("DAWN_RENDER_PROOFS"):
        (Path(os.environ["DAWN_RENDER_PROOFS"])/f"{name}.png").write_bytes(raw)
    return Image.open(BytesIO(raw)).convert("RGB")
def check_visible(im):
    w,h=im.size
    crop=im.crop((int(w*.30),int(h*.27),int(w*.70),int(h*.69))).resize((96,96))
    counts=Counter(tuple(c//8 for c in pix) for pix in crop.get_flattened_data())
    assert len(counts)>14 and counts.most_common(1)[0][1]<96*96*.88,counts.most_common(6)

with sync_playwright() as api:
    browser=api.chromium.launch(executable_path=shutil.which("chromium"),
                               args=["--enable-unsafe-swiftshader"])
    for forced in [False,True]:
        page=browser.new_page(offline=True,viewport=viewport)
        page.set_default_timeout(40000)
        failures=[]
        page.on("pageerror",lambda e: failures.append(str(e)))
        page.route("http://localhost/",lambda r:r.fulfill(path=html,content_type="text/html"))
        page.add_init_script("""if (sessionStorage.fixture) {
          localStorage.setItem("ds.save.2",JSON.stringify({...JSON.parse(sessionStorage.fixture),savedRevision:Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1}));
          sessionStorage.removeItem("fixture");
        }""")
        if forced:
            page.add_init_script("""window.dawnTestBlank=false;
                for(const gl of [WebGLRenderingContext,WebGL2RenderingContext]) {
                  for(const k of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced','drawRangeElements']) {
                    const d=gl.prototype[k];
                    if(d)gl.prototype[k]=function(...args){if(!window.dawnTestBlank)return d.apply(this,args)};
                  }
                }""")
        page.goto("http://localhost/")
        key=page.keyboard.press
        trigger_crash(page)
        if forced: page.evaluate("window.dawnTestBlank=true")
        page.get_by_role("button",name="Пауза",exact=True).click()
        page.get_by_role("heading",name="ДВА МЕСЯЦА",exact=False).wait_for()
        if forced:
            page.wait_for_selector("#game[data-renderer=canvas]",state="attached")
        else:
            page.wait_for_timeout(600)
            assert page.locator("#game").get_attribute("data-renderer")=="webgl"
        check_visible(image(page,"archived-compatibility" if forced else "archived-webgl"))
        key("Escape")
        page.wait_for_selector("#hud")
        page.wait_for_timeout(350)
        check_visible(image(page,"gameplay-compatibility" if forced else "gameplay-webgl"))
        if forced:
            # Remove the injected fault while staying in the same game.
            page.evaluate("window.dawnTestBlank=false")
            page.wait_for_selector("#game[data-renderer=webgl]",state="attached")
            check_visible(image(page))
        else:
            page.set_viewport_size({"width":1080,"height":770})
            page.wait_for_timeout(420)
            check_visible(image(page))
            key("Escape")
            s=page.evaluate("JSON.parse(localStorage.getItem('ds.save.2'))")
            for weather,name in [(0,"water-clear"),(3,"water-fog")]:
                fixture=deepcopy(s)
                fixture.pop("episode",None)
                fixture["player"].update(x=-889.0,z=-995.0,hp=100)
                fixture["dayTime"]=13.4
                fixture["weatherIndex"]=weather
                fixture["weatherTime"]=999
                fixture["zombies"]=[]
                page.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)",fixture)
                page.reload()
                page.click("#start")
                page.wait_for_selector("#hud")
                page.wait_for_timeout(1700)
                snap=image(page,name)
                check_visible(snap)
                if weather==0: clear=snap
                else:
                    # Dawn's lake is on the left of the valley. In mist its
                    # high-frequency highlights must lose contrast.
                    bounds=(125,320,265,515)
                    pix=lambda im: [sum(p)/3 for p in im.crop(bounds).get_flattened_data()]
                    def dev(vals):
                        m=sum(vals)/len(vals)
                        return math.sqrt(sum((v-m)**2 for v in vals)/len(vals))
                    assert dev(pix(snap)) < dev(pix(clear))*.82,(dev(pix(snap)),dev(pix(clear)))
        assert not failures,failures
        page.close()
        print("PASS "+("automatic drawing fallback and 3D recovery" if forced else "real story and game pixels, resize, lake and fog"))
    browser.close()
