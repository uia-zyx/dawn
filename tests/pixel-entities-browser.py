"""Gameplay pixel art probes: linked PBR shader, actual instance styles and draws."""
from copy import deepcopy
from math import pi
from pathlib import Path
import os,shutil
from playwright.sync_api import sync_playwright
from episode_fixture import raw_save
bundle=Path(os.environ.get("DAWN_TEST_BUILD",Path(__file__).resolve().parents[1]/"dist/index.html"))
shots=Path(os.environ.get("DAWN_PIXEL_SHOTS","/tmp/dawn102-pixel-shots"))
shots.mkdir(exist_ok=True)
with sync_playwright() as api:
    browser=api.chromium.launch(executable_path=shutil.which("chromium"),args=["--enable-unsafe-swiftshader"])
    page=browser.new_page(offline=True,viewport={"width":1280,"height":920})
    page.set_default_timeout(65000)
    errors=[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.on("console",lambda m: errors.append(m.text[:2400]) if "Unable to compile effect" in m.text or "SHADER ERROR" in m.text else None)
    page.route("http://localhost/",lambda r:r.fulfill(path=bundle,content_type="text/html"))
    page.add_init_script(r"""localStorage.setItem("ds.shadows","true");localStorage.setItem("ds.quality","medium");
if(sessionStorage.fixture){localStorage.setItem("ds.save.2",JSON.stringify({...JSON.parse(sessionStorage.fixture),savedRevision:Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1}));sessionStorage.removeItem("fixture");}
window.pixelProof={blocks:0,skin:0,human:false,vehicle:false,linked:{},failed:[]};
for(const T of [WebGLRenderingContext,WebGL2RenderingContext]){
 const p=T.prototype,source=p.shaderSource,link=p.linkProgram,compile=p.compileShader,use=p.useProgram;
 const shaders=new WeakMap(),programs=new WeakMap(),current=new WeakMap();
 p.shaderSource=function(sh,s){shaders.set(sh,s);return source.call(this,sh,s);};
 p.compileShader=function(sh){const r=compile.call(this,sh),s=shaders.get(sh)||"";
   if(s.includes("dawnPixelPart")||s.includes("DAWN_ENTITY_PIXEL_ART")){
    if(!this.getShaderParameter(sh,this.COMPILE_STATUS))pixelProof.failed.push(this.getShaderInfoLog(sh));
   }return r;};
 p.linkProgram=function(pr){const s=(this.getAttachedShaders(pr)||[]).map(sh=>shaders.get(sh)||"").join("\n");
  const r=link.call(this,pr);
  if(s.includes("DAWN_ENTITY_PIXEL_ART")&&s.includes("DAWN_PIXEL_LIT_RAMP")){
    const id=s.includes("DAWN_PBR_SKIN")?"skin":"blocks";
    if(!this.getProgramParameter(pr,this.LINK_STATUS)){pixelProof.failed.push([id,this.getProgramInfoLog(pr)]);return r;}
    const attr=this.getAttribLocation(pr,"dawnPixelPart");
    const facts={pbr:s.includes("normalDistributionFunction_TrowbridgeReitzGGX"),
      reflect:/#define\s+REFLECTIONMAP_3D\b/.test(s),
      thin:/#define\s+THIN_INSTANCES\b/.test(s),
      sss:/#define\s+SS_TRANSLUCENCY\b/.test(s),attr:attr>=0};
    programs.set(pr,{id,attr});pixelProof.linked[id]=facts;
  }return r;};
 p.useProgram=function(pr){current.set(this,programs.get(pr));return use.call(this,pr);};
 for(const n of ["drawElements","drawArrays","drawElementsInstanced","drawArraysInstanced"]){
  const f=p[n];if(!f)continue;
  p[n]=function(...args){
    const t=current.get(this);
    if(t){pixelProof[t.id]++;
     if(t.attr>=0&&this.getBufferSubData&&!(pixelProof.human&&pixelProof.vehicle)){
       const b=this.getVertexAttrib(t.attr,this.VERTEX_ATTRIB_ARRAY_BUFFER_BINDING);
       if(b&&this.getVertexAttrib(t.attr,this.VERTEX_ATTRIB_ARRAY_DIVISOR)>0){
         const old=this.getParameter(this.ARRAY_BUFFER_BINDING);
         this.bindBuffer(this.ARRAY_BUFFER,b);
         const drawn=n.endsWith("Instanced")?args.at(-1):1;
         const count=Math.min(this.getBufferParameter(this.ARRAY_BUFFER,this.BUFFER_SIZE)/4,drawn*4,2400*4);
         const a=new Float32Array(count);
         if(count)this.getBufferSubData(this.ARRAY_BUFFER,0,a);
         this.bindBuffer(this.ARRAY_BUFFER,old);
         for(let k=3;k<a.length;k+=4){if(a[k]===1)pixelProof.human=true;if(a[k]===2)pixelProof.vehicle=true;}
       }
     }
    }
    return f.apply(this,args);
  };
 }
}""")
    page.goto("http://localhost/")
    page.fill(".seed input","dawn")
    page.click("#start")
    s=raw_save(page)
    s.pop("episode",None)
    x,z=-143.,-76.
    s["player"].update(x=x,z=z-3.1,car=-1,hp=100)
    s.update(people=[],zombies=[],dayTime=14.1,weatherIndex=0,front=0,weatherTime=999)
    s["generated"]+=["pressure:%i:%i"%(i,j) for i in range(-6,2) for j in range(-5,3)]
    template=s["cars"][0]
    s["cars"]=[]
    for i,(style,color) in enumerate([("sedan",0x6da293),("pickup",0xbc6c3e),("van",0xd3c5a5)]):
        car=deepcopy(template)
        car.update(x=x+(i-1)*6.8,z=z,angle=pi/2,style=style,color=color,speed=0,vx=0,vz=0,hp=160,fuel=70)
        s["cars"].append(car)
    # Independent civilians; no followers required, several different outfits.
    for i,dx,dz in [(2,-2.8,-1.8),(8,2.4,-1.8),(11,-1.4,-.9),(6,2.4,.4)]:
        s["people"].append(dict(id=i,x=x+dx,z=z-3.1+dz,angle=0,hp=100,step=0,hostile=False,follow=False,cooldown=0))
    page.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)",s)
    page.reload()
    page.get_by_text("ПРОДОЛЖИТЬ",exact=True).click()
    page.wait_for_function("pixelProof.blocks>0 && pixelProof.skin>0 && pixelProof.human && pixelProof.vehicle")
    assert page.locator("#game").get_attribute("data-renderer")=="webgl"
    page.wait_for_timeout(800)
    result=page.evaluate("pixelProof")
    assert not result["failed"],result
    for kind in ("blocks","skin"):
        assert all(result["linked"][kind][k] for k in ("pbr","reflect","thin","attr")),result
    assert result["linked"]["skin"]["sss"],result
    page.screenshot(path=shots/"entities-overview.png")
    page.locator("#game").dispatch_event("wheel",{"deltaY":-1280})
    page.mouse.move(900,600)
    page.wait_for_timeout(800)
    page.screenshot(path=shots/"entities-close.png")
    assert not errors,errors
    print("PASS actual PBR pixel entity draw calls:",result,flush=True)
    browser.close()
