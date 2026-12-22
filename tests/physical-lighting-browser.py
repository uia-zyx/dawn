"""Actual PBR light inputs and visible headlights; compare intact vs failed lamps."""
from pathlib import Path
from copy import deepcopy
from io import BytesIO
from math import pi
import os,shutil
from PIL import Image,ImageStat
from playwright.sync_api import sync_playwright
from episode_fixture import raw_save
bundle=Path(os.environ.get("DAWN_TEST_BUILD",Path(__file__).resolve().parents[1]/"dist/index.html"))
out=Path(os.environ.get("DAWN_LIGHT_SHOTS","/tmp/dawn102-shot"));out.mkdir(exist_ok=True)
with sync_playwright() as api:
 b=api.chromium.launch(executable_path=shutil.which("chromium"),args=["--enable-unsafe-swiftshader"])
 p=b.new_page(offline=True,viewport={"width":1100,"height":760})
 p.set_default_timeout(65000)
 errors=[]
 p.on("pageerror",lambda e:errors.append(str(e)))
 p.on("console",lambda m:errors.append(m.text[:1000]) if "Unable to compile effect" in m.text or "SHADER ERROR" in m.text else None)
 p.route("http://localhost/",lambda r:r.fulfill(path=bundle,content_type="text/html"))
 p.add_init_script(r"""localStorage.setItem("ds.shadows","true");localStorage.setItem("ds.quality","medium");
 if(sessionStorage.fixture){const s=JSON.parse(sessionStorage.fixture);s.savedRevision=Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1;localStorage.setItem("ds.save.2",JSON.stringify(s));sessionStorage.removeItem("fixture");}
 window.realLighting={draws:0,cloud:false,ao:false,wet:false,spot:false,shadow:false,failed:[]};
 for(const ctor of [WebGLRenderingContext,WebGL2RenderingContext]){
   const proto=ctor.prototype,source=proto.shaderSource,compile=proto.compileShader,link=proto.linkProgram,use=proto.useProgram;
   const sources=new WeakMap(),programs=new WeakMap();
   proto.shaderSource=function(sh,s){sources.set(sh,s);return source.call(this,sh,s)};
   proto.compileShader=function(sh){const r=compile.call(this,sh);if((sources.get(sh)||"").includes("DAWN_SURFACE_earth")&&!this.getShaderParameter(sh,this.COMPILE_STATUS))realLighting.failed.push(this.getShaderInfoLog(sh));return r};
   proto.linkProgram=function(pr){const s=(this.getAttachedShaders(pr)||[]).map(sh=>sources.get(sh)||"").join("\n");const r=link.call(this,pr);
     if(s.includes("DAWN_SURFACE_earth")&&this.getProgramParameter(pr,this.LINK_STATUS)){window.shaderInspection=s;programs.set(pr,{
       cloud:s.includes("DAWN_DIRECTIONAL_CLOUD")||s.includes(".rgb*=dawnCloudTransmission"),ao:s.includes("finalIrradiance*=dawnContactVisibility"),
       wet:s.includes("DAWN_NATIVE_WET_BRDF")&&s.includes("dawnTerrainRoughness=clamp(mix(dawnTerrainRoughness,.10"),
       spot:/#define\s+SPOTLIGHT[0-5]\b/.test(s)&&/#define\s+LIGHT_FALLOFF_GLTF[0-5]\b/.test(s),
       shadow:/#define\s+SHADOW[0-5]\b/.test(s)});}
     return r};
   const current=new WeakMap();
   proto.useProgram=function(pr){current.set(this,programs.get(pr));return use.call(this,pr)};
   for(const name of ["drawElements","drawArrays","drawElementsInstanced","drawArraysInstanced"]){const f=proto[name];if(!f)continue;
     proto[name]=function(...args){const facts=current.get(this);if(facts){realLighting.draws++;for(const k in facts)realLighting[k]||=facts[k];}return f.apply(this,args)}}
 }
 """)
 p.goto("http://localhost/");p.fill(".seed input","dawn");p.click("#start")
 base=raw_save(p);base.pop("episode",None)
 fixture=deepcopy(base)
 x,z=-143.,-76.
 fixture["player"].update(x=x,z=z,car=0,angle=pi/2,hp=100)
 fixture.update(people=[],zombies=[],dayTime=23.2,front=0,weatherIndex=0,weatherTime=999,groundWetness=.82)
 fixture["generated"]+=[f"pressure:{i}:{j}" for i in range(-6,2) for j in range(-5,3)]
 car=deepcopy(fixture["cars"][0]);car.update(x=x,z=z,angle=pi/2,style="sedan",color=0xbc6c3e,speed=0,vx=0,vz=0,hp=160,fuel=70,panels={"front":0,"rear":0,"left":0,"right":0})
 fixture["cars"]=[car]
 sums=[]
 for name,panels in [("day-materials",{"front":0,"rear":0,"left":0,"right":0}),("lights-intact",{"front":0,"rear":0,"left":0,"right":0}),("lights-broken",{"front":.9,"rear":0,"left":.7,"right":.7})]:
   s=deepcopy(fixture);s["cars"][0]["panels"]=panels
   if name=="day-materials":s["dayTime"]=14.2
   p.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)",s);p.reload();p.get_by_text("ПРОДОЛЖИТЬ",exact=True).click()
   p.wait_for_selector("#carHealth",state="visible")
   p.wait_for_function("realLighting.draws>5")
   if name=="lights-intact":p.wait_for_function("realLighting.spot===true")
   p.wait_for_timeout(1200)
   assert p.locator("#game").get_attribute("data-renderer")=="webgl"
   facts=p.evaluate("realLighting");assert not facts["failed"],facts
   assert facts["ao"] and facts["wet"],facts
   if name=="day-materials":assert facts["cloud"],facts
   raw=p.screenshot();(out/(name+".png")).write_bytes(raw)
   image=Image.open(BytesIO(raw)).convert("RGB")
   # Same east-facing sedan, same ground coordinates; compare ahead of its nose.
   roi=image.crop((630,280,930,510));brightness=sum(ImageStat.Stat(roi).mean)/3
   if name!="day-materials":sums.append(brightness)
   print(name,facts,"front brightness",brightness,flush=True)
 assert sums[0]>sums[1]+4,sums
 assert not errors,errors
 b.close()
