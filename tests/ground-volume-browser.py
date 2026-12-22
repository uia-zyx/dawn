"""Live GPU terrain geometry and PBR soil normal/height in the shipped HTML.
A reproducible exposed stubble field at midday enables visual comparison."""
import os,shutil,math
from pathlib import Path
from playwright.sync_api import sync_playwright
from episode_fixture import raw_save
bundle=Path(os.environ.get("DAWN_TEST_BUILD",Path(__file__).resolve().parents[1]/"dist/index.html"))
shots=Path(os.environ.get("DAWN_GROUND_SHOTS","/tmp/dawn110-ground-shots"));shots.mkdir(exist_ok=True)
expected=os.environ.get("DAWN_EXPECT_VOLUME","true")=="true"
pitting=os.environ.get("DAWN_EXPECT_PITTING",str(expected).lower())=="true"
with sync_playwright() as api:
 b=api.chromium.launch(executable_path=shutil.which("chromium"),args=["--enable-unsafe-swiftshader"])
 p=b.new_page(offline=True,viewport={"width":1280,"height":920});p.set_default_timeout(65000)
 errors=[];p.on("pageerror",lambda e: errors.append(str(e)))
 p.on("console",lambda m:errors.append(m.text[:2500]) if "Unable to compile effect" in m.text or "SHADER ERROR" in m.text else None)
 p.route("http://localhost/",lambda r:r.fulfill(path=bundle,content_type="text/html"))
 p.add_init_script(r"""localStorage.setItem("ds.shadows","true");localStorage.setItem("ds.quality","medium");localStorage.setItem("ds.grain","false");
 if(sessionStorage.fixture){const s=JSON.parse(sessionStorage.fixture);s.savedRevision=Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1;localStorage.setItem("ds.save.2",JSON.stringify(s));sessionStorage.removeItem("fixture");}
 window.groundProof={draws:0,volume:false,pitting:false,mesh:null};
 const q=WebGL2RenderingContext.prototype,source=q.shaderSource,link=q.linkProgram,use=q.useProgram;
 const shaders=new WeakMap(),programs=new WeakMap(),active=new WeakMap(),checked=new WeakSet();
 q.shaderSource=function(sh,s){shaders.set(sh,s);return source.call(this,sh,s)};
 q.linkProgram=function(pr){const s=(this.getAttachedShaders(pr)||[]).map(sh=>shaders.get(sh)||"").join("\n");const r=link.call(this,pr);
 if(s.includes("DAWN_NORMAL_HEIGHT_TERRAIN")&&this.getProgramParameter(pr,this.LINK_STATUS)){
  const attr=this.getAttribLocation(pr,"position");programs.set(pr,{attr,volume:s.includes("DAWN_VOLUME_SOIL"),pitting:s.includes("DAWN_PITTED_EARTH")&&s.includes("soilSample=dawnSurfaceSlope")&&s.includes("parallax/limit")});
 }return r};
 q.useProgram=function(pr){active.set(this,programs.get(pr));return use.call(this,pr)};
 for(const name of ["drawElements","drawArrays","drawElementsInstanced","drawArraysInstanced"]){const f=q[name];if(!f)continue;
 q[name]=function(...args){const a=active.get(this);if(a){
 groundProof.draws++;groundProof.volume||=a.volume;groundProof.pitting||=a.pitting;
 if(a.attr>=0&&this.getVertexAttrib(a.attr,this.VERTEX_ATTRIB_ARRAY_SIZE)===3){
  const pos=this.getVertexAttrib(a.attr,this.VERTEX_ATTRIB_ARRAY_BUFFER_BINDING);
  if(pos&&!checked.has(pos)){checked.add(pos);const old=this.getParameter(this.ARRAY_BUFFER_BINDING);
   this.bindBuffer(this.ARRAY_BUFFER,pos);const bytes=this.getBufferParameter(this.ARRAY_BUFFER,this.BUFFER_SIZE);
   if(bytes>=1089*12){
    const data=new Float32Array(1089*3);this.getBufferSubData(this.ARRAY_BUFFER,0,data);
    if(Math.abs(data[0]+2080)<.01&&Math.abs(data[2]+352)<.01){
     let a=0,c=0,min=Infinity,max=-Infinity;
     for(let i=1;i<32;i++)for(let j=1;j<32;j++){const k=(i*33+j)*3+1;
       const y=data[k];min=Math.min(min,y);max=Math.max(max,y);
       a+=Math.abs(data[k-99]-2*y+data[k+99])+Math.abs(data[k-3]-2*y+data[k+3]);c+=2;}
     groundProof.mesh={range:max-min,curvature:a/c,vertices:bytes/12};
    }
   }this.bindBuffer(this.ARRAY_BUFFER,old);
  }
 }
 }return f.apply(this,args)};
 }
 """.replace('"medium"','"'+os.environ.get("DAWN_NORMAL_QUALITY","medium")+'"'))
 p.goto("http://localhost/");p.fill(".seed input","dawn");p.click("#start")
 s=raw_save(p);s.pop("episode",None)
 s["player"].update(x=-2064,z=-336,car=-1,hp=100,angle=0,invincible=100)
 s.update(cars=[],people=[],zombies=[],dayTime=12.8,weatherIndex=0,front=0,weatherTime=999,groundWetness=0,choices=[True,True],fires=[])
 p.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)",s);p.reload();p.click("#start")
 p.wait_for_function("document.querySelector('#game')?.dataset.rendererStatus==='webgl'&&groundProof.mesh&&groundProof.draws>0")
 result=p.evaluate("groundProof")
 assert result["volume"]==expected,result
 assert result["pitting"]==pitting,result
 assert result["mesh"]["range"]>.08,result
 p.locator("#game").dispatch_event("wheel",{"deltaY":-750});p.wait_for_timeout(900);p.screenshot(path=shots/("ground-pitted.png" if pitting else "ground-old.png"))
 assert not errors,errors
 print("PASS real ground PBR draw and terrain position buffer",result,flush=True)
 b.close()
