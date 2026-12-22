"""Actual WebGL city: two environments with the same seed and working city population."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

url=os.getenv("DAWN_DEV_URL","http://127.0.0.1:5196/")
out=Path(os.getenv("DAWN_CITY_ACTIVITY_SHOTS","/tmp/dawn-citylife101-shots"))
out.mkdir(exist_ok=True,parents=True)
with sync_playwright() as api:
    browser=api.chromium.launch(executable_path=os.getenv("DAWN_CHROMIUM"),
         args=["--enable-unsafe-swiftshader","--no-sandbox"])
    page=browser.new_page(viewport={"width":1360,"height":920})
    page.set_default_timeout(60000)
    js=[]
    page.on("pageerror",lambda e:js.append(str(e)))
    page.add_init_script('localStorage.setItem("ds.shadows","false")')
    page.goto(url)
    page.locator(".seed input").fill("dawn")
    page.locator("#start").click()
    page.wait_for_selector("#hud")
    def attach():
        page.evaluate("""async()=>window.proof={
          city:await import('/src/systems/cityLife.ts'),ruin:await import('/src/systems/urbanResidents.ts'),
          w:(await import('/src/engine/state.ts')).world,episode:await import('/src/engine/episodeLayout.ts'),
          g:await import('/src/engine/region.ts'),map:await import('/src/engine/world.ts'),
          save:await import('/src/systems/save.ts'),cam:await import('/src/engine/camera.ts')}""")
    attach()
    opening=page.evaluate("""()=>{
      const{city,w}=proof;city.updateCityLife(0);
      return {walk:city.cityPedestrians.length,actors:city.cityActivityActors.length,traffic:city.cityDrivers.length,
        zombies:w.zombies.length,post:w.people.some(p=>!!p.urban)};
    }""")
    print("opening city",opening,flush=True)
    assert opening["walk"]>=7 and opening["actors"]>=5 and opening["traffic"]>=4 and opening["zombies"]==0 and not opening["post"]
    opening_market=page.evaluate("""()=>{
      const {city,w,g,map,cam}=proof;const a=g.urbanDistricts.get('0,0').authored;
      w.player.x=a.x-.5;w.player.z=a.z+3;w.player.angle=Math.PI;w.dayTime=11;
      map.updateWorld();cam.updateCamera(0,true);
      // A regular local scan will fill the new camera surroundings.
      w.elapsed+=2;
      city.updateCityLife(0);
      return {x:w.player.x,z:w.player.z,market:city.cityActivityActors.filter(p=>p.spot.kind==='market').length,
        seated:city.cityActivityActors.filter(p=>p.seated).length,walk:city.cityPedestrians.length,traffic:city.cityDrivers.length};
    }""")
    print("market",opening_market,flush=True)
    assert opening_market["market"]>=3 and opening_market["seated"]>=1,opening_market
    page.wait_for_timeout(450)
    page.screenshot(path=out/"city-market.png")
    after=page.evaluate("""()=>{
      const {city,ruin,w,g,map,save,cam}=proof;
      w.episode=null;w.dayTime=16.2;w.player.invincible=100;
      const d=g.urbanDistricts.get('0,0');
      const nearest=d.lots.filter(a=>a.landmark==='office').sort((a,b)=>
        Math.hypot(a.x-w.player.x,a.z-w.player.z)-Math.hypot(b.x-w.player.x,b.z-w.player.z))[0];
      w.player.x=nearest.x-8;w.player.z=nearest.z+nearest.radius+9;w.player.angle=Math.PI;
      map.updateWorld();cam.updateCamera(0,true);w.elapsed+=3;
      city.updateCityLife(0);ruin.updateUrbanResidents();save.save();
      const p=w.people.filter(a=>a.urban);
      return {x:w.player.x,z:w.player.z,residents:p.length,roles:[...new Set(p.map(a=>a.urban))],
        follows:p.some(a=>a.follow),traffic:city.cityDrivers.length,wrecks:w.cars.filter(c=>c.urbanWreck).length};
    }""")
    print("ruined city",after,flush=True)
    assert after["residents"]>=3 and after["wrecks"]>=2 and not after["follows"] and after["traffic"]==0,after
    assert after["roles"] and "lookout" in after["roles"]
    page.wait_for_timeout(450)
    page.screenshot(path=out/"city-survivors.png")
    page.evaluate("()=>proof.save.flushSaveQueue()")
    page.reload()
    page.get_by_text("ПРОДОЛЖИТЬ",exact=True).click()
    page.wait_for_selector("#hud")
    attach()
    persisted=page.evaluate("""()=>{
      const{w}=proof;return {people:w.people.filter(p=>p.urban).length,wrecks:w.cars.filter(c=>c.urbanWreck).length}
    }""")
    assert persisted["people"]>=3 and persisted["wrecks"]>=2,persisted
    assert not js,js
    print("PASS peaceful street/market activity and persistent scattered city survivors/wrecks after outbreak",persisted,flush=True)
    browser.close()
