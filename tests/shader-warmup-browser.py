"""Measure actual shader compilation/linking in WebGL at load and on P weather.
DAWN_EXPECT_WARMUP=0 can compare the previous hosted build without assertions."""
from pathlib import Path
from urllib.parse import urlparse
import json,mimetypes,os,shutil
from playwright.sync_api import sync_playwright
from episode_fixture import raw_save
bundle=Path(os.environ.get("DAWN_NEXT_DIST",Path(__file__).resolve().parents[1]/"dist-next"))
expect_warm=os.environ.get("DAWN_EXPECT_WARMUP","1")=="1"
with sync_playwright() as a:
 b=a.chromium.launch(executable_path=os.environ.get("DAWN_CHROMIUM",shutil.which("chromium")),args=["--enable-unsafe-swiftshader"])
 p=b.new_page(offline=True,viewport={"width":960,"height":540});p.set_default_timeout(100000)
 errors=[];p.on("pageerror",lambda e:errors.append(str(e)))
 p.on("console",lambda m:errors.append(m.text[:2500]) if "Unable to compile effect" in m.text or "SHADER ERROR" in m.text else None)
 def serve(r):
  path=urlparse(r.request.url).path.lstrip('/') or 'index.html';f=bundle/path
  if not f.is_file():return r.fulfill(status=404,body='not found: '+path)
  r.fulfill(path=f,content_type=mimetypes.guess_type(str(f))[0] or 'application/octet-stream')
 p.route("http://localhost/**",serve)
 p.add_init_script(r"""localStorage.setItem("ds.shadows","true");localStorage.setItem("ds.quality",QUALITY);localStorage.setItem("ds.grain","true");
 if(sessionStorage.fixture){const s=JSON.parse(sessionStorage.fixture);s.savedRevision=Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1;localStorage.setItem("ds.save.2",JSON.stringify(s));sessionStorage.removeItem("fixture");}
 window.shaderProof={links:[],draws:{},frameTimes:[],phase:"load"};
 const q=WebGL2RenderingContext.prototype,ss=q.shaderSource,lp=q.linkProgram,up=q.useProgram;
 const source=new WeakMap(),programs=new WeakMap(),active=new WeakMap();
 function kind(s){if(s.includes('float covered=shelter.w'))return 'rain';if(s.includes('float flame=sill'))return 'fire';if(s.includes('DAWN_WATER_DERIVATIVES'))return 'water';if(s.includes('DAWN_SURFACE_earth'))return 'earth';if(s.includes('DAWN_SURFACE_plant'))return 'plant';if(s.includes('DAWN_SURFACE_blocks'))return 'blocks';if(s.includes('DAWN_PBR_SKIN'))return 'skin';if(s.includes('float grainAmount'))return 'grain';return 'other'}
 q.shaderSource=function(sh,s){source.set(sh,s);return ss.call(this,sh,s)};
 q.linkProgram=function(pr){const s=(this.getAttachedShaders(pr)||[]).map(sh=>source.get(sh)||"").join("\n");const k=kind(s),t=performance.now();const r=lp.call(this,pr);shaderProof.links.push({kind:k,phase:shaderProof.phase,t,ms:performance.now()-t,defines:k==="other"?s.split("\n").filter(x=>/^#define (SM_|ALPHA|INSTANCES|THIN_INSTANCES|NORMAL|UV|NUM_BONE|CLIP)/.test(x)):[]});programs.set(pr,k);return r;};
 q.useProgram=function(pr){active.set(this,programs.get(pr));return up.call(this,pr)};
 for(const name of ["drawElements","drawArrays","drawElementsInstanced","drawArraysInstanced"]){const f=q[name];if(!f)continue;q[name]=function(...args){const k=active.get(this);if(k)shaderProof.draws[k]=(shaderProof.draws[k]||0)+1;return f.apply(this,args);};}
 let prev=performance.now();function watch(t){if(shaderProof.phase!=="load")shaderProof.frameTimes.push(t-prev);prev=t;requestAnimationFrame(watch)}requestAnimationFrame(watch);
 """.replace("QUALITY",json.dumps(os.getenv("DAWN_WARM_QUALITY","low"))))
 p.goto("http://localhost/?renderer=webgl");p.fill(".seed input","dawn");p.click("#start");s=raw_save(p)
 s.pop("episode",None)
 s["player"].update(x=-35,z=-28,hp=100,car=-1,invincible=100)
 s["supplies"]["wood"]=3
 s.update(elapsed=9,dayTime=13.45,weatherTime=999,weatherIndex=0,front=0,groundWetness=0,floor=1,lift=0,cars=[],people=[],zombies=[],restingPacked=[],fires=[])
 p.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)",s);p.reload();p.click("#start")
 p.wait_for_function("document.querySelector('#game')?.dataset.rendererStatus==='webgl'")
 warm_info=p.locator("#game").get_attribute("data-shader-warmup")
 initial=p.evaluate("shaderProof")
 print("START",warm_info,[(x["kind"],round(x["ms"],1)) for x in initial["links"]],flush=True)
 if expect_warm:
  info=json.loads(warm_info)
  assert info["completed"]>=8 and info["failed"]==0 and info["done"],info
  assert any(x["kind"]=="rain" for x in initial["links"]) and any(x["kind"]=="fire" for x in initial["links"]) and any(x["kind"]=="water" for x in initial["links"]),initial
 p.evaluate("shaderProof.phase='rain'")
 p.keyboard.press("p");p.wait_for_function("shaderProof.draws.rain>2")
 p.wait_for_timeout(600)
 proof=p.evaluate("shaderProof")
 rain_links=[x for x in proof["links"] if x["phase"]=="rain" and x["kind"]=="rain"]
 if expect_warm:assert not rain_links,rain_links
 print("PASS rain displayed; runtime rain shader links",len(rain_links),"all links",len([x for x in proof["links"] if x["phase"]=="rain"]),flush=True)
 if expect_warm:
  p.evaluate("shaderProof.phase='torch'")
  p.keyboard.press("u")
  p.wait_for_function("document.querySelector('#message')?.textContent.includes('ФОНАРЬ ВКЛЮЧЁН')")
  p.wait_for_timeout(600)
  torch_links=p.evaluate("shaderProof.links.filter(x=>x.phase==='torch')")
  if torch_links:print("DEBUG",[(x["phase"],x["defines"]) for x in proof["links"] if x["kind"]=="other"],torch_links,flush=True)
  assert not torch_links,torch_links
  print("PASS flashlight toggle reused existing shader programs",flush=True)
 assert not errors,errors
 b.close()
