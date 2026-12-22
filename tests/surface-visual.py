"""Actual offline WebGL surface rendering and linked programs."""
from copy import deepcopy
from io import BytesIO
from pathlib import Path
import os,shutil
from PIL import Image,ImageStat
from playwright.sync_api import sync_playwright
from episode_fixture import raw_save
bundle=Path(os.environ.get("DAWN_TEST_BUILD",Path(__file__).resolve().parents[1]/"dist/index.html")).read_bytes()
expected=os.environ.get("DAWN_EXPECT_SURFACES","1")!="0"
contact_expected=os.environ.get("DAWN_EXPECT_CONTACT","1")!="0"
with sync_playwright() as api:
    browser=api.chromium.launch(executable_path=shutil.which("chromium"),args=["--enable-unsafe-swiftshader"])
    page=browser.new_page(offline=True,viewport={"width":1200,"height":840})
    page.set_default_timeout(60000)
    errors=[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.on("console",lambda m: errors.append(m.text) if m.type=="error" else None)
    page.route("http://localhost/",lambda r:r.fulfill(body=bundle,content_type="text/html"))
    page.add_init_script("""localStorage.setItem('ds.shadows','true');
      window.surfacePrograms={earth:0,plant:0,blocks:0,contact:0,failed:[]};
      for(const type of [WebGLRenderingContext,WebGL2RenderingContext]){
        const sources=new WeakMap(), kinds=new WeakMap();
        const src=type.prototype.shaderSource, link=type.prototype.linkProgram, use=type.prototype.useProgram,compile=type.prototype.compileShader;
        type.prototype.shaderSource=function(sh,s){sources.set(sh,s);return src.call(this,sh,s)};
        type.prototype.compileShader=function(sh){const r=compile.call(this,sh); if((sources.get(sh)||'').includes('DAWN_SURFACE_')&&!this.getShaderParameter(sh,this.COMPILE_STATUS))surfacePrograms.failed.push(this.getShaderInfoLog(sh));return r;};
        type.prototype.linkProgram=function(p){
          const a=this.getAttachedShaders(p)||[];
          const all=a.map(s=>sources.get(s)||'').join(' ');
          const tag=all.match(/DAWN_SURFACE_(earth|plant|blocks)/);
          const result=link.call(this,p);
          if(tag){if(!this.getProgramParameter(p,this.LINK_STATUS)){surfacePrograms.failed.push(this.getProgramInfoLog(p));}
            else kinds.set(p,{kind:tag[1],contact:all.includes("DAWN_CONTACT_LIGHT")});}
          return result;
        };
        let current=null;
        type.prototype.useProgram=function(p){current=kinds.get(p)||null;return use.call(this,p)};
        for(const n of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){
          const f=type.prototype[n];if(!f)continue;
          type.prototype[n]=function(...args){if(current){surfacePrograms[current.kind]++; if(current.contact)surfacePrograms.contact++;}return f.apply(this,args)};
        }
      }
      if(sessionStorage.fixture){localStorage.setItem("ds.save.2",JSON.stringify({...JSON.parse(sessionStorage.fixture),savedRevision:Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1}));sessionStorage.removeItem("fixture");}
    """)
    page.goto("http://localhost/")
    page.fill(".seed input","dawn")
    page.click("#start")
    template=raw_save(page)
    for name,x,z,weather in [("meadow",528.5,455.5,0),("forest",-881,-1075,0),("marsh",-906,-973,1),("city",-103,-77,0)]:
        s=deepcopy(template)
        if name!="city":s.pop("episode",None)
        s["player"].update(x=x,z=z,hp=100,car=-1)
        s.update(elapsed=9,dayTime=13.1,weatherTime=999,weatherIndex=weather,
            groundWetness=.72 if weather else 0,floor=1,lift=0,people=[],zombies=[],fires=[])
        page.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)",s)
        page.reload()
        page.get_by_text("ПРОДОЛЖИТЬ",exact=True).click()
        page.wait_for_function(f"document.querySelector('#worldInfo')?.innerText.includes('X {int(x//1)}')")
        page.wait_for_timeout(750)
        assert page.locator("#game").get_attribute("data-renderer")=="webgl"
        result=page.evaluate("surfacePrograms")
        if expected:
            assert not result["failed"],result
            if contact_expected: assert result["contact"]>0,result
            assert result["earth"]>0 and result["blocks"]>0 and (name=="city" or result["plant"]>0),result
        raw=page.screenshot()
        pixels=Image.open(BytesIO(raw)).convert("RGB").crop((220,185,900,685))
        assert max(ImageStat.Stat(pixels).stddev)>9
        if os.environ.get("DAWN_SURFACE_SHOTS"):
            (Path(os.environ["DAWN_SURFACE_SHOTS"])/(name+".png")).write_bytes(raw)
        print("PASS",name,result,flush=True)
    assert not errors,errors
    browser.close()
