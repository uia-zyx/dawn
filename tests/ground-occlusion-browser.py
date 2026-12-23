"""Matched real gameplay view with GL material AO disabled/enabled.
No benchmark claim about the player's GPU: verify the same PBR shader, one
reused contact-map sample and stable draw counts in software WebGL."""
from copy import deepcopy
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
from PIL import Image,ImageStat
from episode_fixture import raw_save
import os,json,mimetypes,shutil,statistics,re
root=Path(os.environ.get("DAWN_VISUAL_DIST",Path(__file__).resolve().parents[1]/"dist-next"))
shots=Path(os.environ.get("DAWN_AO_SHOTS","/tmp/dawn9-ao-shots"));shots.mkdir(parents=True,exist_ok=True)
quality=os.getenv("DAWN_VISUAL_QUALITY","low")
with sync_playwright() as a:
 b=a.chromium.launch(executable_path=os.getenv("DAWN_CHROMIUM",shutil.which("chromium")),args=["--enable-unsafe-swiftshader"])
 p=b.new_page(offline=True,viewport={"width":1000,"height":700});p.set_default_timeout(100000)
 errors=[];p.on("pageerror",lambda e:(errors.append(str(e)),print("ERROR",e,flush=True)))
 p.on("console",lambda m:(errors.append(m.text[:2400]),print("SHADER",m.text[:1200],flush=True)) if m.type=="error" or "Unable to compile effect" in m.text else None)
 def serve(r):
  path=urlparse(r.request.url).path.lstrip("/") or "index.html";f=root/path
  if not f.is_file():return r.fulfill(status=404,body="not found: "+path)
  r.fulfill(path=f,content_type=mimetypes.guess_type(str(f))[0] or "application/octet-stream")
 p.route("http://localhost/**",serve)
 p.add_init_script(r"""localStorage.setItem("ds.shadows","false");localStorage.setItem("ds.grain","false");localStorage.setItem("ds.quality",QUALITY);
 if(sessionStorage.ao!==undefined&&sessionStorage.ao!==null)localStorage.setItem("ds.ao",sessionStorage.ao);
 if(sessionStorage.fixture){const s=JSON.parse(sessionStorage.fixture);s.savedRevision=Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1;localStorage.setItem("ds.save.2",JSON.stringify(s));sessionStorage.removeItem("fixture");}
 window.proof={plant:0,earth:0,occlusion:0,reads:[],frames:[],draws:0,plantDraws:0,earthDraws:0,links:0,phase:false};
 const q=WebGL2RenderingContext.prototype,ss=q.shaderSource,lp=q.linkProgram,up=q.useProgram;
 const source=new WeakMap(),programs=new WeakMap(),active=new WeakMap();
 q.shaderSource=function(sh,s){source.set(sh,s);return ss.call(this,sh,s)};
 q.linkProgram=function(pr){const s=(this.getAttachedShaders(pr)||[]).map(sh=>source.get(sh)||"").join("\n");
 const r=lp.call(this,pr);proof.links++;
 if(this.getProgramParameter(pr,this.LINK_STATUS)){
 const t=s.match(/DAWN_SURFACE_(earth|plant|blocks)/);
 const tag={kind:t?.[1],ao:s.includes("DAWN_GL_AO")&&s.includes("dawnMaterialVisibility"),contactReads:(s.match(/(?:texture2D|texture)\(\s*dawnContactMap\s*,/g)||[]).length};
 programs.set(pr,tag);if(tag.kind==="plant"&&tag.ao)proof.reads.push(tag.contactReads);}
 return r;};
 q.useProgram=function(pr){active.set(this,programs.get(pr));return up.call(this,pr)};
 for(const name of ["drawElements","drawArrays","drawElementsInstanced","drawArraysInstanced"]){const f=q[name];if(!f)continue;q[name]=function(...args){
 const k=active.get(this);if(k){if(k.kind==="plant"){proof.plant++;proof.plantDraws++;}if(k.kind==="earth"){proof.earth++;proof.earthDraws++;}if(k.ao)proof.occlusion++;}proof.draws++;return f.apply(this,args);};}
 let prev=performance.now();function watch(t){if(proof.phase&&proof.draws>0)proof.frames.push({ms:t-prev,draws:proof.draws,plant:proof.plantDraws,earth:proof.earthDraws});
 proof.draws=proof.plantDraws=proof.earthDraws=0;prev=t;requestAnimationFrame(watch)}requestAnimationFrame(watch);
 """.replace("QUALITY",json.dumps(quality)))
 p.goto("http://localhost/?renderer=webgl");p.fill(".seed input","dawn");p.click("#start");p.wait_for_selector("#hud");template=raw_save(p)
 s=deepcopy(template);s.pop("episode",None)
 s["player"].update(x=-670,z=-1126,hp=100,car=-1,invincible=100)
 s.update(elapsed=9,dayTime=9.4,weatherTime=999,weatherIndex=0,front=0,groundWetness=0,floor=1,lift=0,people=[],zombies=[],fires=[],flashlight=False)
 result={}
 for name,enabled in (("ao-off",False),("ao-on",True)):
  p.evaluate("([s,flag])=>{sessionStorage.fixture=JSON.stringify(s);sessionStorage.ao=String(flag);}",[s,enabled])
  p.reload();p.click("#start");p.wait_for_selector("#hud")
  p.wait_for_function("document.querySelector('#game').dataset.rendererStatus==='webgl'&&proof.plant>0&&proof.earth>0&&proof.occlusion>0")
  assert p.evaluate("proof.reads.length>0&&proof.reads.every(x=>x===1)")
  p.locator("#game").dispatch_event("wheel",{"deltaY":-280})
  p.wait_for_timeout(500);p.screenshot(path=shots/(name+".png"))
  p.evaluate("proof.frames=[];proof.phase=true")
  p.wait_for_function("proof.frames.length>=8",timeout=60000)
  data=p.evaluate("proof.phase=false;proof")
  result[name]={"plantDraws":statistics.median(f["plant"] for f in data["frames"]),
    "earthDraws":statistics.median(f["earth"] for f in data["frames"]),
    "draws":statistics.median(f["draws"] for f in data["frames"]),
    "ms":statistics.median(f["ms"] for f in data["frames"]),"links":data["links"],"contactReads":data["reads"]}
  print("PASS",name,result[name],flush=True)
 a0=Image.open(shots/"ao-off.png").convert("L").crop((160,120,840,580))
 a1=Image.open(shots/"ao-on.png").convert("L").crop((160,120,840,580))
 result["luma"]={"off":ImageStat.Stat(a0).mean[0],"on":ImageStat.Stat(a1).mean[0]}
 print("AO ambient change",result["luma"],flush=True)
 assert result["luma"]["on"]<result["luma"]["off"]-.25,result
 assert result["ao-off"]["plantDraws"]>0 and result["ao-on"]["plantDraws"]>0
 # Visible control is reversible and persisted, without shader variants.
 p.keyboard.press("Escape");p.click("#settings")
 p.get_by_role("button",name=re.compile(r"AO \(контактный объём\) · вкл")).click()
 assert p.evaluate("localStorage.getItem('ds.ao')")=="false"
 p.get_by_role("button",name=re.compile(r"AO \(контактный объём\) · выкл")).click()
 assert p.evaluate("localStorage.getItem('ds.ao')")=="true"
 assert not errors,errors
 (shots/"results.json").write_text(json.dumps(result,indent=2))
 b.close()
