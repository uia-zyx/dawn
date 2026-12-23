"""Gameplay integration on a local Vite server; no shipping debug API."""
import os
from playwright.sync_api import sync_playwright

url=os.getenv("DAWN_DEV_URL","http://127.0.0.1:5197/")
with sync_playwright() as api:
    browser=api.chromium.launch(executable_path=os.getenv("DAWN_CHROMIUM"),
         args=["--enable-unsafe-swiftshader","--no-sandbox"])
    page=browser.new_page(viewport={"width":960,"height":540})
    page.set_default_timeout(100000)
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.add_init_script('localStorage.setItem("ds.shadows","false")')
    page.goto(url)
    page.locator(".seed input").fill("dawn")
    page.locator("#start").click()
    page.wait_for_selector("#hud")
    page.evaluate("""async()=>window.proof={
      pressure:await import('/src/systems/pressureZones.ts'),
      st:(await import('/src/engine/state.ts')).world,
      config:await import('/src/config/pressure.ts'),
      region:await import('/src/engine/region.ts'),
      bio:await import('/src/engine/biomes.ts'),
      chunks:await import('/src/engine/world.ts'),
      archive:await import('/src/systems/persistence.ts'),
      save:await import('/src/systems/save.ts')}""")
    assert page.evaluate("()=>proof.st.episode.step===0&&proof.st.zombies.length===0")
    print("PASS peaceful city has zero zombies",flush=True)
    fixtures=page.evaluate("""()=>{
      const {st,region,pressure,bio,config}=proof;
      region.expandAround({x:-900,z:-1000});
      let found={};
      for(let a=-21;a<=-9;a++)for(let b=-24;b<=-13;b++){
        const x=(a+.5)*config.pressureCell,z=(b+.5)*config.pressureCell,t=region.terrain(x,z),p={x,z};
        if(t.edge<14||t.road<8||t.urban||bio.habitat(t)!=='forest'||region.atBuilding(p,18))continue;
        const village=region.villageAround(p);
        if(village&&Math.hypot(village.camp.x-x,village.camp.z-z)<36)continue;
        const zone=pressure.pressureZone(p);
        if(zone.biome!=='forest'||zone.urban||zone.count>1||found[zone.count])continue;
        found[zone.count]={...p,token:'pressure:'+a+':'+b,zone};
      }
      return found;
    }""")
    assert "0" in fixtures and "1" in fixtures,fixtures
    for target in [fixtures["0"],fixtures["1"]]:
        page.evaluate("""target=>{
          const {st,archive,chunks}=proof;
          st.episode=null;st.zombies=[];archive.restoreHorde([]);st.floor=1;st.lift=0;
          st.player.car=null;st.player.x=target.x;st.player.z=target.z;st.player.invincible=100;
          chunks.updateWorld();
        }""",target)
        page.wait_for_function("key=>proof.chunks.generatedCars.has(key)",arg=target["token"])
        state=page.evaluate("""()=>({alive:proof.st.zombies.filter(z=>z.hp>0).length,
           capacity:proof.pressure.nearbyPressureLimit(proof.st.player),elapsed:proof.st.elapsed})""")
        assert state["capacity"]==6 and state["alive"]==target["zone"]["count"],(target,state)
        print("PASS actual forest",target["zone"],state,flush=True)
    page.evaluate("""()=>{
      proof.st.zombies=[];proof.archive.restoreHorde([]);
      proof.save.save();window.clearedAt=proof.st.elapsed;
    }""")
    page.wait_for_function("()=>proof.st.elapsed>clearedAt+2.2")
    assert page.evaluate("()=>proof.st.zombies.length===0")
    saved=page.evaluate("()=>JSON.parse(localStorage.getItem('ds.save.2')).generated")
    assert all(f["token"] in saved for f in fixtures.values()),saved
    print("PASS no forest respawn; completed cells persist in save",flush=True)
    assert not errors,errors
    browser.close()
