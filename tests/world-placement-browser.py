"""Actual Next Vite entry point: seed/start and stream to a generated village."""
import os
from playwright.sync_api import sync_playwright
url=os.getenv("DAWN_DEV_URL","http://127.0.0.1:5196/?renderer=webgl")
with sync_playwright() as api:
    browser=api.chromium.launch(executable_path=os.getenv("DAWN_CHROMIUM"),
         args=["--enable-unsafe-swiftshader","--no-sandbox"])
    p=browser.new_page(viewport={"width":960,"height":540});p.set_default_timeout(100000)
    errors=[];p.on("pageerror",lambda e:errors.append(str(e)))
    p.add_init_script('localStorage.setItem("ds.shadows","false");localStorage.setItem("ds.quality","low")')
    p.goto(url);p.locator(".seed input").fill("dawn");p.locator("#start").click();p.wait_for_selector("#hud")
    p.wait_for_function("document.querySelector('#game')?.dataset.rendererStatus==='webgl'")
    p.evaluate("""async()=>window.layoutProof={
      state:(await import('/src/engine/state.ts')).world,
      region:await import('/src/engine/region.ts'),
      world:await import('/src/engine/world.ts'),
      village:await import('/src/engine/villagePlan.ts')}""")
    proof=p.evaluate("""()=>{
      const {region,village}=layoutProof;
      const villages=[...region.villages.values()];
      const chosen=villages.find(v=>Math.max(Math.abs(v.camp.x),Math.abs(v.camp.z))>400);
      if(!chosen)return null;
      const checks=villages.every(v=>v.houses.every((h,i)=>v.houses.slice(0,i).every(q=>village.villageHouseClearance(h,q))))
      return {chosen,checks,sites:region.sites.filter(x=>x.infrastructure).length}
    }""")
    assert proof and proof["checks"] and proof["sites"]>0,proof
    p.evaluate("""v=>{
      const {state,world}=layoutProof;state.episode=null;state.player.invincible=100;
      state.player.x=v.camp.x;state.player.z=v.camp.z;world.updateWorld()
    }""",proof["chosen"])
    p.wait_for_function("""v=>{const key=Math.floor(v.camp.x/32)+','+Math.floor(v.camp.z/32);
      const c=layoutProof.world.chunks.get(key);return c?.objects.some(o=>o.type==='bench'||o.type==='canopy')}""",arg=proof["chosen"])
    p.wait_for_timeout(500)
    assert p.locator("#game").get_attribute("data-renderer-status")=="webgl"
    assert not errors,errors
    print("PASS Next WebGL streamed village",proof,flush=True)
    browser.close()
