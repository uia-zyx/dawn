"""Actual gameplay input/door animation, passage, occupied close and save test.
Start Vite, then run with DAWN_DEV_URL and DAWN_CHROMIUM for a local Chromium."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
url=os.getenv("DAWN_DEV_URL","http://127.0.0.1:5199/")
out=Path(os.getenv("DAWN_DOOR_SHOTS","/tmp/dawn103-door-shots"));out.mkdir(exist_ok=True)
with sync_playwright() as api:
 b=api.chromium.launch(executable_path=os.getenv("DAWN_CHROMIUM","/tmp/chromium"),args=["--enable-unsafe-swiftshader","--no-sandbox"])
 p=b.new_page(viewport={"width":1100,"height":760})
 p.add_init_script('localStorage.setItem("ds.walkDirection","world");')
 p.set_default_timeout(55000)
 errors=[]
 p.on("pageerror",lambda e:errors.append(str(e)))
 p.add_init_script('localStorage.setItem("ds.shadows","true");localStorage.setItem("ds.quality","medium");')
 p.goto(url);p.locator(".seed input").fill("dawn");p.locator("#start").click();p.wait_for_selector("#hud")
 p.evaluate("""async()=>window.proof={
   st:(await import('/src/engine/state.ts')).world,
   save:(await import('/src/systems/save.ts')).save,
   render:await import('/src/engine/render.ts'),
   region:await import('/src/engine/region.ts'),
   world:await import('/src/engine/world.ts'),
   cam:await import('/src/engine/camera.ts'),
   collision:await import('/src/engine/collision.ts'),
   geometry:await import('/src/engine/doorGeometry.ts'),
   doors:await import('/src/engine/doorState.ts')
 }""")
 result=p.evaluate("""()=>{const {st,region,world,cam,doors,collision}=proof;
   const house=region.atBuilding(st.player),door=[...world.chunks.values()].flatMap(c=>c.objects).find(o=>o.type==='door'&&Math.abs(o.x-house.x)<.12&&Math.abs(o.z-house.z-house.radius)<.12);
   if(!door)throw Error('No starting-house centered south door');
   window.doorId=door.id;window.frames=[];
   st.player.x=door.x;st.player.z=door.z+1.65;st.player.angle=Math.PI;cam.updateCamera(0,true);
   const getDoor=()=>[...world.chunks.values()].flatMap(c=>c.objects).find(o=>o.id===doorId);
   window.getDoor=getDoor;
   proof.render.scene.onAfterRenderObservable.add(()=>{
     const d=getDoor();if(d)frames.push([doors.doorProgress(d),!!collision.obstacleAt(d.x,d.z,.38,1),
       proof.render.scene.getMeshByName('animated-door-leaves')?.thinInstanceCount||0]);
   });
   return {id:door.id,x:door.x,z:door.z,closed:collision.obstacleAt(door.x,door.z,.38,1)?.id}
 }""")
 print("FIXTURE",result,flush=True)
 assert result["id"]==result["closed"]
 p.wait_for_function("document.querySelector('#tip')?.innerText.includes('ОТКРЫТЬ ДВЕРЬ')")
 p.locator("#game").dispatch_event("wheel",{"deltaY":-1100})
 p.wait_for_timeout(650)
 p.screenshot(path=out/"door-closed.png")
 p.keyboard.press("e")
 p.wait_for_function("proof.doors.doorProgress(getDoor())>=.999")
 p.wait_for_function("frames.some(f=>f[0]>.01&&f[0]<.99&&f[2]>0)")
 p.wait_for_function("!proof.collision.obstacleAt(getDoor().x,getDoor().z,.38,1)")
 p.wait_for_function("document.querySelector('#tip')?.innerText.includes('ЗАКРЫТЬ ДВЕРЬ')")
 print("OPEN",p.evaluate("frames.filter(f=>f[0]>.01&&f[0]<.99).slice(-8)"),flush=True)
 p.screenshot(path=out/"door-open.png")
 p.keyboard.down("w")
 try:p.wait_for_function("proof.st.player.z<getDoor().z-.84",timeout=30000)
 finally:p.keyboard.up("w")
 p.screenshot(path=out/"door-entered.png")
 # Do not close a door on someone in its swing arc.
 p.evaluate("""()=>{const d=getDoor(),l=proof.geometry.doorLeaf(d,proof.doors.doorSide(d),.5);proof.st.player.x=l.x;proof.st.player.z=l.z;proof.cam.updateCamera(0,true)}""")
 p.keyboard.press("e")
 p.wait_for_function("document.querySelector('#message')?.innerText.includes('Проход занят')")
 assert p.evaluate("proof.st.openDoors.has(doorId)")
 p.evaluate("""()=>{proof.st.player.x=getDoor().x;proof.st.player.z=getDoor().z+1.65;proof.cam.updateCamera(0,true)}""")
 p.keyboard.press("e")
 p.wait_for_function("proof.doors.doorProgress(getDoor())<.001")
 assert p.evaluate("proof.collision.obstacleAt(getDoor().x,getDoor().z,.38,1)?.id===doorId")
 p.keyboard.press("e")
 p.wait_for_function("proof.doors.doorProgress(getDoor())>=.999")
 p.evaluate("()=>proof.save()")
 p.wait_for_function("JSON.parse(localStorage.getItem('ds.save.2')).openDoors.includes(doorId)")
 print("PASS closed/open swing, actual passage and occupied close guard; saved door",result["id"],flush=True)
 assert not errors,errors
 b.close()
