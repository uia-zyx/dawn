"""Render ordinary rain and storm on the real WebGL application entry point."""
from io import BytesIO
from pathlib import Path
import os
import shutil
from PIL import Image, ImageChops, ImageStat
from playwright.sync_api import sync_playwright
from episode_fixture import raw_save

bundle = Path(os.environ.get("DAWN_TEST_BUILD", Path(__file__).resolve().parents[1] / "dist/index.html")).read_bytes()
with sync_playwright() as api:
    browser = api.chromium.launch(executable_path=shutil.which("chromium"), args=["--enable-unsafe-swiftshader"])
    page = browser.new_page(offline=True, viewport={"width": 1200, "height": 840})
    page.set_default_timeout(50000)
    errors, unexpected = [], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("request", lambda r: unexpected.append(r.url) if r.url.endswith(".fx") else None)
    page.route("http://localhost/", lambda r: r.fulfill(body=bundle, content_type="text/html"))
    page.add_init_script("""localStorage.setItem("ds.shadows","true");
        window.rainShaders = {drops:false, wet:false, draws:0};
        for (const type of [WebGLRenderingContext, WebGL2RenderingContext]) {
          const proto=type.prototype, ribbonShaders=new WeakSet(), ribbonPrograms=new WeakSet();
          const bound=new WeakMap();
          const shaderSource=proto.shaderSource, attachShader=proto.attachShader;
          const useProgram=proto.useProgram, drawElements=proto.drawElements;
          proto.shaderSource=function(shader, source) {
            if(source.includes('float covered=shelter.w')) {
              rainShaders.drops=true;
              ribbonShaders.add(shader);
            }
            if(source.includes('float groundWet=flatGround')) rainShaders.wet=true;
            return shaderSource.call(this,shader,source);
          };
          proto.attachShader=function(program,shader) {
            if(ribbonShaders.has(shader)) ribbonPrograms.add(program);
            return attachShader.call(this,program,shader);
          };
          proto.useProgram=function(program) {
            bound.set(this,program);
            return useProgram.call(this,program);
          };
          proto.drawElements=function(...args) {
            if(ribbonPrograms.has(bound.get(this))) rainShaders.draws++;
            return drawElements.apply(this,args);
          };
        }
        if(sessionStorage.fixture){localStorage.setItem("ds.save.2",JSON.stringify({...JSON.parse(sessionStorage.fixture),savedRevision:Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1}));
        sessionStorage.removeItem("fixture");}""")
    page.goto("http://localhost/")
    page.fill(".seed input", "dawn")
    page.click("#start")
    save = raw_save(page)
    for name, condition, place in [("city-dry",0,(-103,-77)),("city-rain",1,(-103,-77)),("lakeside-storm",4,(-881,-1075))]:
        sample = dict(save)
        if condition==4: sample.pop("episode",None)
        sample["player"].update(x=place[0],z=place[1],hp=100,car=-1)
        sample.update(elapsed=6, dayTime=13.1, weatherTime=999, weatherIndex=condition,
            floor=1, lift=0, people=[], zombies=[], fires=[], groundWetness=.73 if condition else 0)
        page.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)", sample)
        page.reload()
        page.get_by_text("ПРОДОЛЖИТЬ", exact=True).click()
        page.wait_for_function(f"document.querySelector('#worldInfo')?.innerText.includes('X {place[0]}')")
        page.wait_for_timeout(900)
        assert page.locator("#game").get_attribute("data-renderer") == "webgl"
        assert page.evaluate("rainShaders.wet")
        if condition:
            page.wait_for_function("rainShaders.drops && rainShaders.draws > 2")
        else:
            assert page.evaluate("rainShaders.draws") == 0
        raw = page.screenshot()
        pixels = Image.open(BytesIO(raw)).convert("RGB").crop((230,185,900,685))
        assert max(ImageStat.Stat(pixels).stddev) > 10
        if condition:
            page.wait_for_timeout(500)
            newer=Image.open(BytesIO(page.screenshot())).convert("RGB").crop((230,185,900,685))
            difference = max(ImageStat.Stat(ImageChops.difference(pixels,newer)).mean)
            assert difference > .07, difference
        if os.environ.get("DAWN_RAIN_SHOTS"):
            (Path(os.environ["DAWN_RAIN_SHOTS"]) / (name + ".png")).write_bytes(raw)
        print("PASS", name, page.evaluate("rainShaders"), flush=True)
    assert not errors and not unexpected, [errors, unexpected]
    browser.close()
