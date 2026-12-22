"""Existing ash ledger and persistent wetness, actual PBR material in an offline
production build. No shader/mesh mocking; the legacy fixture reproduces the
reported diagonal smearing beside the roadside workshop."""
import os,shutil,math
from pathlib import Path
from copy import deepcopy
from playwright.sync_api import sync_playwright
from episode_fixture import raw_save
bundle=Path(os.environ.get("DAWN_TEST_BUILD",Path(__file__).resolve().parents[1]/"dist/index.html"))
shots=Path(os.environ.get("DAWN_ASH_SHOTS","/tmp/dawn109-ash-shots"));shots.mkdir(exist_ok=True)
with sync_playwright() as api:
 b=api.chromium.launch(executable_path=shutil.which("chromium"),args=["--enable-unsafe-swiftshader"])
 p=b.new_page(offline=True,viewport={"width":1280,"height":920})
 p.set_default_timeout(60000)
 errors=[]
 p.on("pageerror",lambda e: errors.append(str(e)))
 p.on("console",lambda m:errors.append(m.text[:2500]) if "Unable to compile effect" in m.text or "SHADER ERROR" in m.text else None)
 p.route("http://localhost/",lambda r:r.fulfill(path=bundle,content_type="text/html"))
 p.add_init_script(r"""localStorage.setItem("ds.shadows","false");localStorage.setItem("ds.quality","medium");localStorage.setItem("ds.grain","false");
 if(sessionStorage.fixture){const s=JSON.parse(sessionStorage.fixture);s.savedRevision=Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1;localStorage.setItem("ds.save.2",JSON.stringify(s));sessionStorage.removeItem("fixture");}
 window.surfaceProof={draws:0,ash:false,edge:false,wet:false,normal:false};
 const q=WebGL2RenderingContext.prototype,source=q.shaderSource,link=q.linkProgram,use=q.useProgram;
 const sources=new WeakMap(),programs=new WeakMap(),active=new WeakMap(),checked=new WeakSet();
 q.shaderSource=function(sh,s){sources.set(sh,s);return source.call(this,sh,s)};
 q.linkProgram=function(pr){const s=(this.getAttachedShaders(pr)||[]).map(sh=>sources.get(sh)||"").join("\n");const r=link.call(this,pr);
 if(s.includes("DAWN_ASH_SURFACE")&&s.includes("DAWN_WET_ISOTROPIC")&&this.getProgramParameter(pr,this.LINK_STATUS)){
  const attr=this.getAttribLocation(pr,"dawnWinter");programs.set(pr,{attr,wet:s.includes("DAWN_NATIVE_WET_BRDF"),normal:s.includes("DAWN_NORMAL_HEIGHT_TERRAIN")});
 }return r};
 q.useProgram=function(pr){active.set(this,programs.get(pr));return use.call(this,pr)};
 for(const name of ["drawElements","drawArrays","drawElementsInstanced","drawArraysInstanced"]){const f=q[name];if(!f)continue;
 q[name]=function(...args){const a=active.get(this);if(a){
 surfaceProof.draws++;surfaceProof.wet||=a.wet;surfaceProof.normal||=a.normal;
 if(a.attr>=0&&this.getVertexAttrib(a.attr,this.VERTEX_ATTRIB_ARRAY_SIZE)===3){
  const pos=this.getVertexAttrib(a.attr,this.VERTEX_ATTRIB_ARRAY_BUFFER_BINDING);
  if(pos&&!checked.has(pos)){checked.add(pos);const old=this.getParameter(this.ARRAY_BUFFER_BINDING);
   this.bindBuffer(this.ARRAY_BUFFER,pos);const data=new Float32Array(this.getBufferParameter(this.ARRAY_BUFFER,this.BUFFER_SIZE)/4);
   this.getBufferSubData(this.ARRAY_BUFFER,0,data);this.bindBuffer(this.ARRAY_BUFFER,old);
   for(let i=2;i<data.length;i+=3){surfaceProof.ash||=data[i]>.95;surfaceProof.edge||=data[i]>.05&&data[i]<.95;}
  }
 }
 }return f.apply(this,args)};
 }
 """)
 p.goto("http://localhost/");p.fill(".seed input","dawn");p.click("#start")
 s=raw_save(p);s.pop("episode",None)
 x,z=-855,-1021
 s["player"].update(x=x,z=z,car=-1,hp=100,angle=0,invincible=100)
 s.update(people=[],zombies=[],dayTime=10.56,weatherIndex=0,front=0,weatherTime=999,groundWetness=0,choices=[True,True],fires=[])
 s["generated"]+=["pressure:%i:%i"%(i,j) for i in range(math.floor(x/56)-3,math.floor(x/56)+4) for j in range(math.floor(z/56)-3,math.floor(z/56)+4)]
 ash=deepcopy(s)
 for dx in range(-9,18):
  for dz in range(-15,16):
   if (dx/22)**2+(dz/18)**2<1 and dx>=-6+int(2*math.cos(dz*.43)):
    ash["collected"].append(f"grass-ash:{x+dx},{z+dz}")
 marks={v for v in ash["collected"] if v.startswith("grass-ash:")}
 assert len(marks)>450
 def load(data):
  p.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)",data)
  p.reload();p.click("#start")
  p.wait_for_function("document.querySelector('#game')?.dataset.rendererStatus==='webgl'&&surfaceProof.draws>0")
  p.wait_for_timeout(500)
  assert p.locator("#compatibility-canvas").is_hidden()
 load(ash)
 result=p.evaluate("surfaceProof")
 assert all(result[k] for k in ("ash","edge","wet","normal")),result
 assert marks<={v for v in raw_save(p)["collected"] if v.startswith("grass-ash:")}
 p.screenshot(path=shots/"ash-no-shadow.png")
 print("PASS old brush scar draws dedicated PBR soot mask, full and feathered cells, persistent ash",len(marks),result,flush=True)
 wet=deepcopy(s);wet["groundWetness"]=.93
 load(wet)
 result=p.evaluate("surfaceProof")
 assert result["wet"] and result["normal"] and not result["ash"],result
 assert raw_save(p)["groundWetness"]>.85 and not any(v.startswith("grass-ash:") for v in raw_save(p)["collected"])
 p.screenshot(path=shots/"wet-clear.png")
 assert not errors,errors
 print("PASS clear sky with existing moisture, isotropic wet PBR, no ash mask",result,flush=True)
 b.close()
