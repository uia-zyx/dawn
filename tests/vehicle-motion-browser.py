"""Actual in-game dacha route via browser controls. The dev modules expose
the real renderer pose without adding a production debug global.
Run with: npm run dev -- --host 127.0.0.1 --port 5198, then this test."""
import os,math,shutil
from playwright.sync_api import sync_playwright
from episode_fixture import raw_save
url=os.environ.get("DAWN_TEST_URL","http://127.0.0.1:5198/")
with sync_playwright() as api:
 b=api.chromium.launch(executable_path=shutil.which("chromium"),args=["--enable-unsafe-swiftshader"])
 p=b.new_page(viewport={"width":1000,"height":700})
 p.set_default_timeout(60000)
 errors=[]
 p.on("pageerror",lambda e: errors.append(str(e)))
 p.add_init_script("""localStorage.setItem("ds.shadows","false");localStorage.setItem("ds.quality","low");
 if(sessionStorage.fixture){const s=JSON.parse(sessionStorage.fixture);s.savedRevision=Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1;localStorage.setItem("ds.save.2",JSON.stringify(s));sessionStorage.removeItem("fixture");}
 """)
 p.goto(url);p.fill(".seed input","dawn");p.click("#start")
 s=raw_save(p);s["episode"]["step"]=1;s["player"].update(**s["episodeWaypoints"][1],car=-1)
 p.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)",s);p.reload();p.click("#start")
 p.wait_for_function("document.querySelector('#game')?.dataset.rendererStatus==='webgl'")
 p.keyboard.press("e");p.wait_for_selector("#carHealth")
 p.evaluate("""async()=>{
  const [{world},{vehicleRenderPose,vehicleChassisPose},{camera},{suspensionAt},{waterDepth}]=await Promise.all([
   import('/src/engine/state.ts'),import('/src/engine/vehiclePresentation.ts'),import('/src/engine/render.ts'),
   import('/src/engine/vehicleSupport.ts'),import('/src/engine/river.ts')]);
  const car=world.player.car;window.metrics=[];window.metricsStarted={x:car.x,z:car.z,angle:car.angle,elapsed:world.elapsed};
  function sample(){
   const phys=world.player.car;if(!phys||window.metrics.length>500)return;
   const view=vehicleRenderPose(phys),fit=vehicleChassisPose(phys),support=suspensionAt(view);
   const target=support.base+support.average-Math.min(1.9,waterDepth(view)*.76)-Math.min(.37,(phys.bog?.sink??0)*.37);
   metrics.push({t:world.elapsed,px:phys.x,pz:phys.z,vx:view.x,vz:view.z,speed:phys.speed,cx:camera.position.x,cz:camera.position.z-31,
    expectedY:target,y:fit?.y,pitch:fit?.pitch,roll:fit?.roll,bog:phys.bog?.sink??0,hp:phys.hp});
   requestAnimationFrame(sample);
  }
  requestAnimationFrame(sample);
 }""")
 p.keyboard.down("w")
 try:
  p.wait_for_function("""()=>{const m=metrics.at(-1),s=metricsStarted;return m&&Math.hypot(m.px-s.x,m.pz-s.z)>9;}""",timeout=55000)
 finally:p.keyboard.up("w")
 p.keyboard.press("Escape")
 m=p.evaluate("metrics");s0=p.evaluate("metricsStarted")
 assert len(m)>5 and m[-1]["hp"]==m[0]["hp"]==160,(len(m),m[-1])
 valid=[a for a in m if a["y"] is not None]
 # No extrapolation: the hull is at most one fixed step behind physical
 # motion. The camera follows that same pose, not a second stepped target.
 lag=max(math.hypot(a["px"]-a["vx"],a["pz"]-a["vz"]) for a in valid)
 assert lag<.48,lag
 assert max(abs(a["expectedY"]-a["y"]) for a in valid)<.181
 sx,sz=math.sin(s0["angle"]),math.cos(s0["angle"])
 def along(x,z):return (x-s0["x"])*sx+(z-s0["z"])*sz
 positions=[along(a["vx"],a["vz"]) for a in valid]
 camera=[along(a["cx"],a["cz"]) for a in valid]
 assert all(b>=a-.025 for a,b in zip(positions,positions[1:])),positions
 assert all(b>=a-.09 for a,b in zip(camera,camera[1:])),camera
 assert positions[-1]>8 and abs(camera[-1]-positions[-1])<4
 assert max(abs(a["pitch"]) for a in valid)<.36 and max(abs(a["roll"]) for a in valid)<.39
 saved=raw_save(p);physical=saved["cars"][saved["player"]["car"]]
 assert math.hypot(physical["x"]-m[-1]["px"],physical["z"]-m[-1]["pz"])<1
 assert not errors,errors
 print("PASS actual driving",len(valid),"frames; distance",round(positions[-1],3),"max presentation lag",round(lag,4),
       "max chassis correction",round(max(abs(a["expectedY"]-a["y"]) for a in valid),5),
       "camera lead",round(camera[-1]-positions[-1],3),flush=True)
 b.close()
