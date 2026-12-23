from copy import deepcopy
from pathlib import Path
import os,shutil
from playwright.sync_api import sync_playwright
from episode_fixture import raw_save
bundle=Path(os.environ.get("DAWN_TEST_BUILD",Path(__file__).resolve().parents[1]/"dist/index.html")).read_bytes()
out=Path(os.environ.get("DAWN_SSS_SHOTS","/tmp/dawn101-high"));out.mkdir(exist_ok=True)
with sync_playwright() as api:
    browser=api.chromium.launch(executable_path=shutil.which("chromium"), args=["--enable-unsafe-swiftshader"])
    page=browser.new_page(offline=True,viewport={"width":1024,"height":700})
    page.set_default_timeout(55000)
    errors=[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.on("console",lambda m: errors.append(m.text) if "Unable to compile effect" in m.text or "SHADER ERROR" in m.text else None)
    page.route("http://localhost/",lambda r:r.fulfill(body=bundle,content_type="text/html"))
    page.add_init_script(r"""localStorage.setItem("ds.shadows","true");localStorage.setItem("ds.quality","high");
    if(sessionStorage.fixture){localStorage.setItem("ds.save.2",JSON.stringify({...JSON.parse(sessionStorage.fixture),savedRevision:Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1}));sessionStorage.removeItem("fixture");}
    window.sssCheck={skin:0,plant:0,post:0,water:0,blocks:0,earth:0,linked:{},failed:[]};
    for(const type of [WebGLRenderingContext,WebGL2RenderingContext]){
      const cache=new WeakMap(),tags=new WeakMap();
      const shader=type.prototype.shaderSource,link=type.prototype.linkProgram,compile=type.prototype.compileShader,use=type.prototype.useProgram;
      type.prototype.shaderSource=function(sh,s){cache.set(sh,s);return shader.call(this,sh,s);};
      const name=(s)=>s.includes("DAWN_PBR_INSTANCE")?"blocks":s.includes("DAWN_SURFACE_earth")?"earth":s.includes("DAWN_PBR_SKIN")?"skin":s.includes("DAWN_SURFACE_plant")?"plant":s.includes("irradianceAndDiffusionProfile")?"post":s.includes("sunset,swim,fogDensity")?"water":null;
      type.prototype.compileShader=function(sh){const r=compile.call(this,sh);const t=cache.get(sh)||"";
        if(name(t)&&!this.getShaderParameter(sh,this.COMPILE_STATUS))sssCheck.failed.push([name(t),this.getShaderInfoLog(sh)]);
        return r;
      };
      type.prototype.linkProgram=function(p){
        const src=(this.getAttachedShaders(p)||[]).map(s=>cache.get(s)||"").join("\n");
        const r=link.call(this,p),id=name(src);
        if(id&&(id==="blocks"||id==="earth"||id==="post"||id==="water"||/#define\s+SS_TRANSLUCENCY\b/.test(src))){
          const facts={pbr:src.includes("normalDistributionFunction_TrowbridgeReitzGGX"),ibl:/#define\s+REFLECTIONMAP_3D\b/.test(src),scatter:/#define\s+SS_SCATTERING\b/.test(src),prepass:/#define\s+PREPASS\b/.test(src),diffuse:/computeDiffuseTransmittedLighting/.test(src),shadow:/#define\s+SHADOW[0-5]\b/.test(src),
            contact:src.includes("DAWN_CONTACT_LIGHT"),alpha:/#define\s+ALPHATEST\b/.test(src),
            mask:/#define\s+SS_TRANSLUCENCY_USE_INTENSITY_FROM_THICKNESS\b/.test(src),
            nativeMask:!/#define\s+SS_USE_GLTF_TEXTURES\b/.test(src),
            wind:src.includes("gust*bend"),thin:/#define\s+THIN_INSTANCES\b/.test(src)};
          if(this.getProgramParameter(p,this.LINK_STATUS)){
            tags.set(p,id);sssCheck.linked[id]=facts;
          }else sssCheck.failed.push([id,this.getProgramInfoLog(p)]);
        }
        return r;
      };
      const current=new WeakMap();
      type.prototype.useProgram=function(p){current.set(this,tags.get(p));return use.call(this,p);};
      for(const call of ["drawElements","drawArrays","drawElementsInstanced","drawArraysInstanced"]){
        const original=type.prototype[call];if(!original)continue;
        type.prototype[call]=function(...args){
          const id=current.get(this);if(id)sssCheck[id]++;
          return original.apply(this,args);
        };
      }
    }""")
    page.goto("http://localhost/")
    page.fill(".seed input","dawn")
    page.click("#start")
    template=raw_save(page)
    for name,x,z,hour in [("foliage-backlit",728,417,18.55),("skin-closeup",-869,-1000,11.50),("water-clear",-889,-995,14.4)]:
        if os.environ.get("DAWN_SSS_CASE") not in (None,name): continue
        s=deepcopy(template)
        s.pop("episode",None)
        s["player"].update(x=x,z=z,hp=100,car=-1)
        s.update(elapsed=9,dayTime=hour,weatherTime=999,weatherIndex=0,groundWetness=0,
                 floor=1,lift=0,people=[],zombies=[],fires=[])
        if name=="skin-closeup":
            s["people"]=[
              dict(id=i,x=x+dx,z=z+dz,angle=0,hp=100,step=0,hostile=False,follow=False,cooldown=0)
              for i,dx,dz in [(2,-2.8,-1.8),(8,2.4,-1.8),(11,-1.4,-.9),(6,2.4,.4)]]
        page.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)",s)
        page.reload()
        page.get_by_text("ПРОДОЛЖИТЬ",exact=True).click()
        page.wait_for_selector("#hud")
        if name=="skin-closeup":
            page.locator("#game").dispatch_event("wheel",{"deltaY":-1280})
            page.mouse.move(580,710)
        page.wait_for_function("sssCheck.skin>0 && sssCheck.plant>0 && sssCheck.post>0")
        if name=="water-clear":page.wait_for_function("sssCheck.water>0")
        assert page.locator("#compatibility-canvas").is_hidden()
        page.wait_for_timeout(650)
        result=page.evaluate("sssCheck")
        assert not result["failed"],result
        assert all(result[id]>0 and result["linked"][id]["pbr"] and result["linked"][id]["ibl"] for id in ("blocks","earth")),result
        assert result["linked"]["skin"]["scatter"] and result["linked"]["skin"]["prepass"],result
        assert result["linked"]["skin"]["diffuse"] and result["linked"]["skin"]["thin"],result
        assert all(result["linked"]["plant"][name] for name in ("diffuse","alpha","mask","nativeMask","wind")),result
        page.screenshot(path=out/(name+".png"))
        print("PASS",name,result,flush=True)
    assert not errors,errors
    browser.close()
