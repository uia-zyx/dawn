"""Integrated game proof: actual water mesh uses source alpha blending
after the opaque land draw, preserves the bed and does not write depth."""
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
from PIL import Image,ImageChops,ImageStat
from episode_fixture import raw_save
import os,json,mimetypes,shutil
root=Path(os.environ.get("DAWN_VISUAL_DIST",Path(__file__).resolve().parents[1]/"dist-next"))
shots=Path(os.environ.get("DAWN_WATER_SHOTS","/tmp/dawn-water-transmission"));shots.mkdir(parents=True,exist_ok=True)
quality=os.getenv("DAWN_VISUAL_QUALITY","medium")
with sync_playwright() as a:
 b=a.chromium.launch(executable_path=os.getenv("DAWN_CHROMIUM",shutil.which("chromium")),args=["--enable-unsafe-swiftshader"])
 p=b.new_page(offline=True,viewport={"width":1280,"height":880});p.set_default_timeout(120000)
 errors=[];p.on("pageerror",lambda e:errors.append(str(e)))
 p.on("console",lambda m:errors.append(m.text[:2400]) if "Unable to compile effect" in m.text or "SHADER ERROR" in m.text else None)
 def serve(r):
  path=urlparse(r.request.url).path.lstrip("/") or "index.html";f=root/path
  if not f.is_file():return r.fulfill(status=404,body="not found: "+path)
  r.fulfill(path=f,content_type=mimetypes.guess_type(str(f))[0] or "application/octet-stream")
 p.route("http://localhost/**",serve)
 p.add_init_script(r"""localStorage.setItem("ds.shadows","true");localStorage.setItem("ds.grain","false");localStorage.setItem("ds.quality",QUALITY);
 if(sessionStorage.fixture){const s=JSON.parse(sessionStorage.fixture);s.savedRevision=Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1;localStorage.setItem("ds.save.2",JSON.stringify(s));sessionStorage.removeItem("fixture");}
 window.waterProof={land:0,water:0,correctBlend:0,afterLand:0,suppressed:0,skip:false};
 const q=WebGL2RenderingContext.prototype,ss=q.shaderSource,lp=q.linkProgram,up=q.useProgram;
 const source=new WeakMap(),programs=new WeakMap(),active=new WeakMap();
 q.shaderSource=function(sh,s){source.set(sh,s);return ss.call(this,sh,s)};
 q.linkProgram=function(pr){const s=(this.getAttachedShaders(pr)||[]).map(sh=>source.get(sh)||"").join("\n");const r=lp.call(this,pr);
 if(this.getProgramParameter(pr,this.LINK_STATUS))programs.set(pr,s.includes("DAWN_WATER_TRANSMISSION")?"water":s.includes("DAWN_SURFACE_earth")?"land":null);return r;};
 q.useProgram=function(pr){active.set(this,programs.get(pr));return up.call(this,pr);};
 for(const name of ["drawElements","drawArrays","drawElementsInstanced","drawArraysInstanced"]){
  const f=q[name];if(!f)continue;
  q[name]=function(...args){
   const kind=active.get(this);
   if(kind==="land")waterProof.land++;
   if(kind==="water"){
    if(waterProof.skip){waterProof.suppressed++;return;}
    waterProof.water++;if(waterProof.land>0)waterProof.afterLand++;
    if(this.isEnabled(this.BLEND)&&!this.getParameter(this.DEPTH_WRITEMASK)
      &&this.getParameter(this.BLEND_SRC_RGB)===this.SRC_ALPHA
      &&this.getParameter(this.BLEND_DST_RGB)===this.ONE_MINUS_SRC_ALPHA)waterProof.correctBlend++;
   }
   return f.apply(this,args);
  };
 }
 """.replace("QUALITY",json.dumps(quality)))
 p.goto("http://localhost/?renderer=webgl");p.fill(".seed input","dawn");p.click("#start");p.wait_for_selector("#hud")
 s=raw_save(p);s.pop("episode",None)
 s["player"].update(x=-889,z=-995,hp=100,car=-1,invincible=100)
 s.update(elapsed=9,dayTime=12,weatherTime=999,weatherIndex=0,front=0,groundWetness=0,floor=1,lift=0,people=[],zombies=[],fires=[])
 p.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)",s);p.reload();p.click("#start");p.wait_for_selector("#hud")
 p.wait_for_function("document.querySelector('#game').dataset.rendererStatus==='webgl'&&waterProof.water>0&&waterProof.land>0")
 p.locator("#game").dispatch_event("wheel",{"deltaY":-160});p.wait_for_timeout(500)
 proof=p.evaluate("waterProof")
 assert proof["correctBlend"]==proof["water"] and proof["afterLand"]==proof["water"],proof
 p.screenshot(path=shots/"transparent-water.png")
 p.evaluate("waterProof.skip=true")
 p.wait_for_function("waterProof.suppressed>0");p.wait_for_timeout(500)
 p.screenshot(path=shots/"underwater-terrain-proof.png")
 # Same visible lake region from the known deterministic camera and fixture.
 water=Image.open(shots/"transparent-water.png").convert("RGB").crop((25,300,340,665))
 terrain=Image.open(shots/"underwater-terrain-proof.png").convert("RGB").crop((25,300,340,665))
 delta=ImageStat.Stat(ImageChops.difference(water,terrain)).mean
 assert max(delta)>4,delta
 assert max(ImageStat.Stat(terrain).stddev)>2,"No visible bed texture"
 assert not errors,errors
 result={"proof":proof,"lakeMeanDelta":delta}
 (shots/"results.json").write_text(json.dumps(result,indent=2))
 print("PASS actual game water blend and visible terrain",result,flush=True)
 b.close()
