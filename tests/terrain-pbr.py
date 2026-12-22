"""Offline WebGL A/B. Verify the GGX fragment is linked AND drawn by Dawn."""
from copy import deepcopy
from io import BytesIO
from pathlib import Path
import math
import os
import shutil
from PIL import Image, ImageStat
from playwright.sync_api import sync_playwright
from episode_fixture import raw_save

bundle=Path(os.environ.get("DAWN_TEST_BUILD",Path(__file__).resolve().parents[1]/"dist/index.html"))
shots=os.environ.get("DAWN_PBR_SHOTS")
old=os.environ.get("DAWN_PBR_BASELINE")=="1"

with sync_playwright() as api:
    browser=api.chromium.launch(executable_path=shutil.which("chromium"),args=["--enable-unsafe-swiftshader"])
    page=browser.new_page(offline=True,viewport={"width":1080,"height":740})
    page.set_default_timeout(55_000)
    errors=[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.on("console",lambda m: errors.append(m.text[:2400]) if m.type=="error" and "Shader" in m.text else None)
    page.route("http://localhost/",lambda r:r.fulfill(path=bundle,content_type="text/html"))
    page.add_init_script("""localStorage.setItem("ds.shadows","true");if(sessionStorage.fixture){
      const s=JSON.parse(sessionStorage.fixture);s.savedRevision=Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1;
      localStorage.setItem("ds.save.2",JSON.stringify(s));sessionStorage.removeItem("fixture");
    }
    window.dawnShaders={earth:null};
    const wrapped=new WeakSet();
    for(const ctor of [window.WebGLRenderingContext,window.WebGL2RenderingContext]){
      if(!ctor||wrapped.has(ctor.prototype))continue;
      wrapped.add(ctor.prototype);
      const proto=ctor.prototype,source=proto.shaderSource,attach=proto.attachShader,use=proto.useProgram;
      const fragments=new WeakMap(),programs=new WeakMap();
      proto.shaderSource=function(shader,text){
        if(text.includes("DAWN_SURFACE_earth"))fragments.set(shader,text);
        return source.call(this,shader,text);
      };
      proto.attachShader=function(program,shader){
        const src=fragments.get(shader);
        if(src?.includes("dawnMineralMap"))programs.set(program,src);
        return attach.call(this,program,shader);
      };
      proto.useProgram=function(program){
        const src=program&&programs.get(program);
        if(src&&this.getProgramParameter(program,this.LINK_STATUS)){
          window.dawnShaders.earth={
            pbr:src.includes("normalDistributionFunction_TrowbridgeReitzGGX"),
            materialRoughness:src.includes("metallicRoughness=vec2(0.,dawnTerrainRoughness)"),
            frost:src.includes("dawnWeatherFrost"),
            fogParity:src.includes("DAWN_FOG_TRANSMITTANCE"),
            directionalShadow:[0,1,2,3,4,5].some(i=>src.includes("#define SHADOW"+i)),
            cloud:src.includes("dawnCloudMask"),
            contact:src.includes("dawnContactMap"),
            wet:src.includes("dawnWetSky"),
          };
          programs.delete(program);
        }
        return use.call(this,program);
      };
    }
    """)
    page.goto("http://localhost/")
    page.fill(".seed input","dawn")
    page.click("#start")
    template=raw_save(page)
    for name,x,z,weather,wet in [
        ("ruined-avenue", -178.15,-74.52,0,0),
        ("wet-asphalt", -178.15,-74.52,1,.95),
        ("alpine-summit",368184.5,-42153.5,0,.0),
        ("alpine-snowline",368242,-42026,2,.48),
    ]:
        if os.environ.get("DAWN_PBR_CASE") not in (None,name): continue
        s=deepcopy(template)
        s.pop("episode",None)
        s.update(cars=[],people=[],zombies=[],dayTime=8.4 if name=="alpine-snowline" else 14.1,weatherIndex=weather,
                 front=weather,weatherTime=999,groundWetness=wet)
        s["player"].update(x=x,z=z,car=-1)
        for cx in range(math.floor(x/56)-3,math.floor(x/56)+4):
            for cz in range(math.floor(z/56)-3,math.floor(z/56)+4):
                s["generated"].append(f"pressure:{cx}:{cz}")
        page.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)",s)
        page.reload()
        page.get_by_text("ПРОДОЛЖИТЬ",exact=True).click()
        page.wait_for_function("window.dawnShaders?.earth!==null")
        assert page.locator("#game").get_attribute("data-renderer")=="webgl"
        code=page.evaluate("window.dawnShaders.earth")
        if old: assert not code["pbr"],code
        else: assert code["pbr"] and code["materialRoughness"] and code["frost"],code
        assert code["contact"] and code["wet"],code
        if not old and os.environ.get("DAWN_PBR_FOG_REQUIRED")=="1": assert code["fogParity"],code
        if os.environ.get("DAWN_PBR_SHADOW_REQUIRED")=="1": assert code["directionalShadow"],code
        page.wait_for_timeout(800)
        raw=page.screenshot()
        pixels=Image.open(BytesIO(raw)).convert("RGB").crop((200,165,880,640))
        if shots: (Path(shots)/f"{name}.png").write_bytes(raw)
        assert max(ImageStat.Stat(pixels).stddev)>(3 if weather else 7),(name,ImageStat.Stat(pixels).stddev)
        # Software WebGL frame pacing only; not a claim about hardware FPS.
        frames=page.evaluate("""()=>new Promise(resolve=>{
          const stamps=[];const next=t=>{stamps.push(t);if(stamps.length<24)requestAnimationFrame(next);
          else resolve(stamps.at(-1)-stamps[0]);};
          requestAnimationFrame(next);
        })""")
        print(name,code,"wall ms/RAF",round(frames/23,1),flush=True)
    assert not errors,errors
    browser.close()
