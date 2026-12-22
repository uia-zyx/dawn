"""Gameplay integration using a local Vite server, not a shipping debug API."""
import os
from math import hypot
from pathlib import Path
from playwright.sync_api import sync_playwright

url=os.getenv("DAWN_DEV_URL","http://127.0.0.1:5187/")
out=Path(os.getenv("DAWN_ANIMAL_SHOTS","/tmp/dawn-animals97-shots"))
out.mkdir(exist_ok=True)
with sync_playwright() as api:
    browser=api.chromium.launch(executable_path=os.getenv("DAWN_CHROMIUM"),
         args=["--enable-unsafe-swiftshader","--no-sandbox"])
    page=browser.new_page(viewport={"width":1280,"height":800})
    page.set_default_timeout(50000)
    js_errors=[]
    page.on("pageerror",lambda e:js_errors.append(str(e)))
    page.add_init_script('localStorage.setItem("ds.shadows","false")')
    page.goto(url)
    page.locator(".seed input").fill("dawn")
    page.locator("#start").click()
    page.wait_for_selector("#hud")
    page.evaluate("""async()=>window.testAnimals={
      mod:await import('/src/systems/animals.ts'),st:(await import('/src/engine/state.ts')).world,
      save:(await import('/src/systems/save.ts')).save,render:await import('/src/engine/models.ts'),
      combat:await import('/src/systems/combat.ts')}""")
    page.wait_for_function("""()=>[...testAnimals.mod.wildlife()].some(a=>a.kind==='bird')""")
    assert page.evaluate("""()=>[...testAnimals.mod.wildlife()].every(a=>!a.infected)""")
    assert page.evaluate("""()=>[...testAnimals.mod.wildlife()].length<=26""")
    print("PASS peaceful city naturally generated bounded, uninfected wildlife",flush=True)
    page.evaluate("""()=>{const {st}=testAnimals;st.episode=null;st.zombies=[];
      st.player.x=-869;st.player.z=-1011;st.player.invincible=100}""")
    page.wait_for_function("""()=>[...testAnimals.mod.wildlife()].some(a=>a.infected&&a.kind==='dog')""")
    page.wait_for_function("""()=>[...testAnimals.mod.wildlife()].some(a=>a.infected&&a.kind==='bird')""")
    motion=page.evaluate("""()=>[...testAnimals.mod.wildlife()].filter(a=>a.kind==='bird').map(a=>[a.animalId,a.x,a.z])""")
    page.wait_for_timeout(950)
    assert page.evaluate("""moves=>moves.some(([id,x,z])=>[...testAnimals.mod.wildlife()].some(
      a=>a.animalId===id&&Math.hypot(a.x-x,a.z-z)>.12))""",motion)
    print("PASS seeded post-outbreak birds and dogs include infected variants and birds move",flush=True)
    page.evaluate("""()=>{const {mod,st}=testAnimals;
      let a=[...mod.wildlife()].find(a=>a.kind==='dog'&&a.infected);
      st.player.x=a.x+.4;st.player.z=a.z+.6;st.player.hp=90;st.player.invincible=0;st.zombies=[];
      st.player.angle=Math.atan2(a.x-st.player.x,a.z-st.player.z);
      window.testAnimalId=a.animalId}""")
    page.wait_for_function("()=>testAnimals.st.player.hp<90")
    page.evaluate("""()=>{const{combat,mod,st}=testAnimals;
      const a=[...mod.wildlife()].find(a=>a.animalId===testAnimalId);
      st.player.angle=Math.atan2(a.x-st.player.x,a.z-st.player.z);
      window.animalHp=a.hp; combat.shoot();}""")
    assert page.evaluate("""()=>[...testAnimals.mod.wildlife()].find(a=>a.animalId===testAnimalId).hp<animalHp""")
    page.screenshot(path=out/"infected-dog.png")
    print("PASS infected dog wounds player; player can hit it with an in-game shot",flush=True)
    page.evaluate("""()=>{const{mod,st}=testAnimals;st.player.invincible=60;
      st.player.x=-867;st.player.z=-1001;
      const dog=mod.adoptDog('Барс',{x:st.player.x+4,z:st.player.z});
      dog.hp=72;mod.setPetWaiting(true);}""")
    initial=page.evaluate("()=>[testAnimals.st.pet.x,testAnimals.st.pet.z]")
    page.wait_for_timeout(650)
    assert page.evaluate("()=>[testAnimals.st.pet.x,testAnimals.st.pet.z]")==initial
    page.evaluate("""()=>{const{mod,st}=testAnimals;st.player.x+=9;mod.setPetWaiting(false);}""")
    page.wait_for_function("""coords=>{const{pet}=testAnimals.st;return Math.hypot(pet.x-coords[0],pet.z-coords[1])>.35}""",arg=initial)
    page.evaluate("""()=>{const{mod,st}=testAnimals;st.player.x=st.pet.x;st.player.z=st.pet.z-2.6;
      mod.setPetWaiting(true);testAnimals.save();}""")
    page.wait_for_timeout(800)
    page.screenshot(path=out/"bars-companion.png")
    data=page.evaluate("""()=>JSON.parse(localStorage.getItem('ds.save.2')).pet""")
    assert data["name"]=="Барс" and data["hp"]==72 and data["waiting"]
    page.reload()
    page.get_by_text("ПРОДОЛЖИТЬ",exact=True).click()
    page.wait_for_selector("#hud")
    after=page.evaluate("""async()=>{const {world}=await import('/src/engine/state.ts');return world.pet}""")
    assert after==data,(after,data)
    print("PASS dog follows, obeys wait and retains name/position/health after reload",flush=True)
    assert not js_errors,js_errors
    browser.close()
