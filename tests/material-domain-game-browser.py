"""A production gameplay material shader proof with a schema-valid seeded
save (no initial episode load or second shader warmup). One location/run."""
import json,os,shutil,mimetypes
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
from PIL import Image,ImageStat
root=Path(os.environ.get("DAWN_VISUAL_DIST",Path(__file__).resolve().parents[1]/"dist-next"))
scene=os.getenv("DAWN_MATERIAL_SCENE","field")
x,z,hour,zoom={"field":(-2064,-336,12.7,-680),"forest":(-870,-1084,15.2,-230),"marsh":(-670,-1126,9.4,-280),"city":(-216,-116.25,17.4,0)}[scene]
fixture={"version":2,"layout":4,"savedRevision":1,"seed":"dawn","episode":None,
 "player":{"x":x,"z":z,"angle":0,"hp":100,"step":0,"stamina":100,"meds":2,"car":-1,"invincible":60},
 "cars":[],"choices":[],"ending":"","weapons":[[12,None],[30,150],[6,42],[5,35],[1,24],[1,16]],"currentWeapon":0,
 "elapsed":9,"dayTime":hour,"kills":0,"wave":0,"waveTime":999,"weatherIndex":0,"weatherTime":999,
 "spawnTime":999,"generated":[],"destroyed":[],"collected":[],"people":[],"zombies":[],"drops":[],"groundWetness":0}
with sync_playwright() as a:
 b=a.chromium.launch(executable_path=os.getenv("DAWN_CHROMIUM",shutil.which("chromium")),args=["--enable-unsafe-swiftshader","--no-sandbox"])
 p=b.new_page(offline=True,viewport={"width":1280,"height":880})
 p.set_default_timeout(120000)
 errors=[];p.on("pageerror",lambda e:(errors.append(str(e)),print("ERROR",e,flush=True)))
 p.on("console",lambda m:(errors.append(m.text[:3000]),print("SHADER",m.text[:1500],flush=True)) if m.type=="error" or "Unable to compile effect" in m.text else None)
 def serve(r):
  path=urlparse(r.request.url).path.lstrip("/") or "index.html";f=root/path
  if not f.is_file():return r.fulfill(status=404,body="not found: "+path)
  r.fulfill(path=f,content_type=mimetypes.guess_type(str(f))[0] or "application/octet-stream")
 p.route("http://localhost/**",serve)
 p.add_init_script("localStorage.setItem('ds.save.2',"+json.dumps(json.dumps(fixture))+");localStorage.setItem('ds.quality',"+json.dumps(os.getenv("DAWN_VISUAL_QUALITY","medium"))+");localStorage.setItem('ds.grain','false');localStorage.setItem('ds.shadows','true');")
 p.add_init_script(r"""window.proof={earth:0,plant:0,blocks:0,domain:0,vertexPigment:0,water:0};
 const q=WebGL2RenderingContext.prototype,ss=q.shaderSource,lp=q.linkProgram,up=q.useProgram;
 const source=new WeakMap(),programs=new WeakMap(),active=new WeakMap();
 q.shaderSource=function(sh,s){source.set(sh,s);return ss.call(this,sh,s)};
 q.linkProgram=function(pr){const s=(this.getAttachedShaders(pr)||[]).map(sh=>source.get(sh)||"").join("\n");const r=lp.call(this,pr);if(this.getProgramParameter(pr,this.LINK_STATUS)){
 const t=s.match(/DAWN_SURFACE_(earth|plant|blocks)/);programs.set(pr,{kind:t?.[1],domain:s.includes('DAWN_APERIODIC_SURFACES'),vertexPigment:s.includes('dawnPlantToneV=dawnDomain(positionUpdated.xz).tone'),water:s.includes('DAWN_WATER_DERIVATIVES')});}return r;};
 q.useProgram=function(pr){active.set(this,programs.get(pr));return up.call(this,pr)};
 for(const name of ["drawElements","drawArrays","drawElementsInstanced","drawArraysInstanced"]){const f=q[name];if(!f)continue;q[name]=function(...args){const k=active.get(this);if(k){if(k.kind)proof[k.kind]++;if(k.domain)proof.domain++;if(k.vertexPigment)proof.vertexPigment++;if(k.water)proof.water++;}return f.apply(this,args);};}
 """)
 p.goto("http://localhost/?renderer=webgl");print("loaded menu",scene,flush=True);p.click("#start");p.wait_for_selector("#hud");print("HUD",scene,flush=True)
 p.wait_for_function("document.querySelector('#game').dataset.rendererStatus==='webgl'&&proof.earth>0&&proof.plant>0")
 p.wait_for_function("JSON.parse(localStorage.getItem('ds.save.2')||'{}').layout===4")
 saved=p.evaluate("JSON.parse(localStorage.getItem('ds.save.2')).player");assert abs(saved["x"]-x)<5 and abs(saved["z"]-z)<5,(saved,x,z)
 if os.getenv("DAWN_EXPECT_DOMAIN","1")=="1":
  p.wait_for_function("proof.domain>0&&proof.vertexPigment>0")
 if zoom:p.locator("#game").dispatch_event("wheel",{"deltaY":zoom})
 p.wait_for_timeout(500)
 proof=p.evaluate("proof")
 path=Path(os.getenv("DAWN_MATERIAL_SHOT","/tmp/dawn10-"+scene+".png"))
 p.screenshot(path=path)
 assert max(ImageStat.Stat(Image.open(path).convert("RGB").crop((200,160,1080,730))).stddev)>9
 assert not errors,errors
 print("PASS gameplay",scene,proof,"screenshot",str(path),flush=True)
 b.close()
