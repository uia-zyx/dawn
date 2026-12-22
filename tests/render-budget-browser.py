"""Repeatable actual-WebGL draw/upload budget, city and meadow.
Counts are GPU API work, not a hardware-independent FPS promise."""
import os,shutil,json
from pathlib import Path
from copy import deepcopy
from playwright.sync_api import sync_playwright
from episode_fixture import raw_save
bundle=Path(os.environ.get("DAWN_TEST_BUILD",Path(__file__).resolve().parents[1]/"dist/index.html"))
with sync_playwright() as api:
 b=api.chromium.launch(executable_path=shutil.which("chromium"),args=["--enable-unsafe-swiftshader"])
 p=b.new_page(offline=True,viewport={"width":1100,"height":760});p.set_default_timeout(90000)
 errors=[];p.on("pageerror",lambda e: errors.append(str(e)))
 p.route("http://localhost/",lambda r:r.fulfill(path=bundle,content_type="text/html"))
 p.add_init_script(r"""localStorage.setItem("ds.shadows","true");localStorage.setItem("ds.quality","medium");localStorage.setItem("ds.grain","false");
 if(sessionStorage.fixture){const s=JSON.parse(sessionStorage.fixture);s.savedRevision=Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1;localStorage.setItem("ds.save.2",JSON.stringify(s));sessionStorage.removeItem("fixture");}
 window.budget={calls:0,triangles:0,uploads:0,bytes:0};
 const q=WebGL2RenderingContext.prototype;
 for(const n of ["drawElements","drawArrays","drawElementsInstanced","drawArraysInstanced"]){
  const f=q[n];q[n]=function(...a){
    budget.calls++;
    const count=n.includes("Elements")?a[1]:a[2];
    const instances=n.endsWith("Instanced")?(n.includes("Elements")?a[4]:a[3]):1;
    if(a[0]===this.TRIANGLES)budget.triangles+=count*instances/3;
    return f.apply(this,a);
  };
 }
 const sub=q.bufferSubData;q.bufferSubData=function(...a){
   budget.uploads++;budget.bytes+=(a.length>=5&&a[4]>0?a[4]*(a[2].BYTES_PER_ELEMENT||1):a[2]?.byteLength||0);
   return sub.apply(this,a);
 };
 """)
 p.goto("http://localhost/");p.fill(".seed input","dawn");p.click("#start")
 base=raw_save(p)
 def sample(name,s):
  p.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)",s);p.reload();p.click("#start")
  p.wait_for_function("document.querySelector('#game')?.dataset.rendererStatus==='webgl'")
  p.wait_for_timeout(1000)
  result=p.evaluate("""()=>new Promise(resolve=>{
    let frames=[],start=performance.now(),last=start,old={...budget},first={...budget};
    function tick(now){
      if(now>last)frames.push(now-last);last=now;
      if(now-start<3000)return requestAnimationFrame(tick);
      frames.sort((a,b)=>a-b);const n=frames.length;
      resolve({frames:n,medianMs:frames[Math.floor(n*.5)],p95Ms:frames[Math.min(n-1,Math.floor(n*.95))],
        drawCallsPerFrame:(budget.calls-first.calls)/n,trianglesPerFrame:(budget.triangles-first.triangles)/n,
        uploadsPerFrame:(budget.uploads-first.uploads)/n,uploadBytesPerFrame:(budget.bytes-first.bytes)/n,
        width:document.querySelector('#game').width,renderer:document.querySelector('#game').dataset.renderer});
    }requestAnimationFrame(tick);
  })""")
  assert result["renderer"]=="webgl" and result["drawCallsPerFrame"]>1,result
  print(name,json.dumps(result),flush=True)
 city=deepcopy(base);city["player"].update(x=101,z=-76,car=-1,hp=100)
 city.update(dayTime=11.6,weatherTime=999,front=0)
 sample("city",city)
 field=deepcopy(base);field.pop("episode",None)
 field["player"].update(x=-1100,z=-824,car=-1,hp=100,invincible=100)
 field.update(people=[],zombies=[],dayTime=13.7,weatherIndex=0,front=0,weatherTime=999,groundWetness=0,choices=[True,True],fires=[])
 sample("field",field)
 assert not errors,errors
 b.close()
