"""Profile synchronous world-update calls in a real Vite dev browser.
Run Vite on loopback first; use DAWN_PROFILE_URL and DAWN_CHROMIUM if needed.
This uses a synthetic fixed 5 m/s path, not total frame time or a GPU benchmark.
A continuous evaluate intentionally excludes worker message scheduling and renders."""
from playwright.sync_api import sync_playwright
import json,os,shutil,statistics
from pathlib import Path
url=os.environ.get("DAWN_PROFILE_URL","http://127.0.0.1:5199/")
with sync_playwright() as a:
    b=a.chromium.launch(executable_path=os.environ.get("DAWN_CHROMIUM",shutil.which("chromium")),args=["--enable-unsafe-swiftshader"])
    p=b.new_page(viewport={"width":960,"height":540})
    p.set_default_timeout(120000)
    errors=[];p.on("pageerror",lambda e: errors.append(str(e)))
    p.add_init_script('localStorage.setItem("ds.shadows","false");localStorage.setItem("ds.quality","low");localStorage.setItem("ds.grain","false")')
    p.goto(url);p.fill(".seed input","dawn");p.click("#start");p.wait_for_selector("#hud")
    p.wait_for_function("document.querySelector('#game').dataset.rendererStatus==='webgl'")
    records=p.evaluate("""async()=>{const{world:w}=await import('/src/engine/state.ts'),map=await import('/src/engine/world.ts');w.state='paused';w.player.car=null;
      const records=[];const routes=[['city',51,-2],['forest',-870,-1011]];for(const [kind,x,z] of routes){
        map.resetWorldChunks();w.player.x=x;w.player.z=z;map.updateWorld();w.elapsed+=1;let prevX=Math.floor(x/32);
        for(let i=1;i<=180;i++){
          w.player.x=x+i*.65;w.elapsed+=.13;const cx=Math.floor(w.player.x/32),cz=Math.floor(z/32),crossed=prevX!==cx;
          let t0=performance.now();if(crossed)map.updateWorld(false,false,true);let t1=performance.now();map.updateWorld(true,true);let t2=performance.now();
          let mandatory=0;for(let a=cx-1;a<=cx+1;a++)for(let b=cz-1;b<=cz+1;b++){const c=map.chunks.get(a+','+b);if(c?.visualReady)mandatory++}
          records.push({kind,i,crossed,sim:t1-t0,visual:t2-t1,count:map.chunks.size,ready:[...map.chunks.values()].filter(c=>c.visualReady).length,mandatory});
          prevX=cx;
        }
      }return records;}""")
    for kind in ("city","forest"):
        rows=[r for r in records if r["kind"]==kind]
        crossed=[r for r in rows if r["crossed"]];total=[r["sim"]+r["visual"] for r in rows]
        print(kind,json.dumps({"crossings":len(crossed),"worst_boundary_ms":max(r["sim"]+r["visual"] for r in crossed),
              "worst_update_ms":max(total),"p95_ms":sorted(total)[int(len(total)*.95)-1],"total_ms":sum(total),
              "max_chunks":max(r["count"] for r in rows),"mandatory_ready_at_crossings":[r["mandatory"] for r in crossed]}),flush=True)
        assert len(crossed)==4 and all(r["mandatory"]==9 for r in crossed)
    if os.environ.get("DAWN_PROFILE_OUT"):Path(os.environ["DAWN_PROFILE_OUT"]).write_text(json.dumps(records))
    assert not errors,errors
    b.close()
