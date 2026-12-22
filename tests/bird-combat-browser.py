"""Actual in-game mouse aiming at elevated wildlife, falling corpse and reload persistence."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
url=os.getenv("DAWN_DEV_URL","http://127.0.0.1:5198/")
out=Path(os.getenv("DAWN_BIRD_SHOTS","/tmp/dawn102-bird-shots"));out.mkdir(exist_ok=True)
with sync_playwright() as api:
 b=api.chromium.launch(executable_path=os.getenv("DAWN_CHROMIUM","/tmp/chromium"),args=["--enable-unsafe-swiftshader","--no-sandbox"])
 p=b.new_page(viewport={"width":1100,"height":760})
 p.set_default_timeout(50000)
 errors=[]
 p.on("pageerror",lambda e:errors.append(str(e)))
 p.add_init_script('localStorage.setItem("ds.shadows","false");localStorage.setItem("ds.quality","low");')
 p.goto(url);p.locator(".seed input").fill("dawn");p.locator("#start").click();p.wait_for_selector("#hud")
 p.evaluate("""async()=>window.proof={
   animals:await import('/src/systems/animals.ts'),st:(await import('/src/engine/state.ts')).world,
   save:(await import('/src/systems/save.ts')).save,render:await import('/src/engine/render.ts'),
   player:await import('/src/systems/player.ts'),region:await import('/src/engine/region.ts'),
   input:await import('/src/systems/input.ts'),world:await import('/src/engine/world.ts'),
   aim:await import('/src/systems/birdShot.ts'),cam:await import('/src/engine/camera.ts')
 }""")
 p.evaluate("""()=>{const {st,cam}=proof;st.episode=null;st.zombies=[];st.people=[];st.cars=[];
   st.player.x=-143;st.player.z=-76;st.player.invincible=100;cam.updateCamera(0,true)}""")
 p.wait_for_function("""()=>[...proof.animals.wildlife()].filter(a=>a.kind==='bird').length>=2""")
 p.evaluate("""()=>{const {st,cam,animals}=proof;st.zombies=[];st.people=[];st.player.x=-143;st.player.z=-76;cam.updateCamera(0,true);
  const birds=[...animals.wildlife()].filter(a=>a.kind==='bird');
  window.ids=[birds[0].animalId,birds[1].animalId];
  birds[0].x=-138;birds[0].z=-76;birds[0].home={x:-138,z:-76};birds[0].height=3.6;birds[0].infected=false;
  birds[1].x=-136;birds[1].z=-77.5;birds[1].home={x:-136,z:-77.5};birds[1].height=3.8;birds[1].infected=true;
  st.currentWeapon=3;st.shootCD=0;st.reloadTime=0;
 }""")
 p.wait_for_timeout(300)
 p.screenshot(path=out/"airborne.png")
 for i in [0,1]:
   result=p.evaluate("""i=>{const{animals,st,render,region,input,aim,player,cam}=proof;
     const a=[...animals.wildlife()].find(a=>a.animalId===ids[i]);st.zombies=[];st.people=[];
     st.player.x=-143;st.player.z=-76;cam.updateCamera(0,true);
     a.x=-138;a.z=-76;a.height=3.5;a.home={x:a.x,z:a.z};
     const c=render.camera,ratio=31/34,sy=Math.hypot(34,31)/34;
     const x=innerWidth*.5*(1+(a.x-c.position.x)/c.orthoRight);
     const z=innerHeight*.5*(1+(a.z-c.position.z+(c.position.y-region.elevation(a.x,a.z)-a.height-.14)*ratio)/(c.orthoTop*sy));
     const selected=aim.aimedBird(x,z)?.animalId;
     const before=a.hp;st.shootCD=0;st.reloadTime=0;
     dispatchEvent(new PointerEvent('pointerdown',{button:0,clientX:x,clientY:z}));
     player.updatePlayer(1/60);
     dispatchEvent(new PointerEvent('pointerup',{button:0,clientX:x,clientY:z}));
     return {id:a.animalId,selected,before,after:a.hp,alt:a.height,hit:proof.world.destroyed.has(a.animalId),trace:st.tracers.at(-1),infected:a.infected}
   }""",i)
   print("SHOT",result,flush=True)
   assert result["id"]==result["selected"] and result["before"]>0 and result["after"]==0 and result["alt"]>=3.3 and result["hit"],result
   assert abs(result["trace"]["pitch"])>.12,result
 p.wait_for_function("""()=>[...proof.animals.wildlife()].filter(a=>ids.includes(a.animalId)).every(a=>a.height<.04&&a.hp===0)""")
 p.screenshot(path=out/"fallen.png")
 p.evaluate("()=>proof.save()")
 p.wait_for_function("()=>ids.every(id=>JSON.parse(localStorage.getItem('ds.save.2')).destroyed.includes(id))")
 print("PASS two flying birds including infected killed via real mouse input; fall and persistent IDs verified",flush=True)
 assert not errors,errors
 b.close()
