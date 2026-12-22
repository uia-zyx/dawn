"""Dawn client regression: streamed, persisted fire and regrowth in Chromium."""
import os
from playwright.sync_api import sync_playwright

url=os.getenv("DAWN_DEV_URL","http://127.0.0.1:5193/")
with sync_playwright() as api:
    browser=api.chromium.launch(executable_path=os.getenv("DAWN_CHROMIUM"),
         args=["--enable-unsafe-swiftshader","--no-sandbox"])
    page=browser.new_page(viewport={"width":960,"height":540})
    page.set_default_timeout(45000)
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.add_init_script('localStorage.setItem("ds.shadows","false")')
    page.goto(url)
    page.locator(".seed input").fill("dawn")
    page.locator("#start").click()
    page.wait_for_selector("#hud")
    def attach():
        page.evaluate("""async()=>window.proof={
          grass:await import('/src/systems/grassAction.ts'),
          w:(await import('/src/engine/state.ts')).world,
          g:await import('/src/engine/region.ts'),map:await import('/src/engine/world.ts'),
          save:await import('/src/systems/save.ts')}""")
    attach()
    start=page.evaluate("""()=>{
      const{grass,w,g,map}=proof;
      w.episode=null;w.front=0;w.weatherIndex=0;w.groundWetness=0;w.weatherTime=900;
      w.floor=1;w.lift=0;w.player.car=null;w.player.invincible=100;
      w.zombies=[];w.people=[];w.fires=[];w.supplies.wood=3;
      g.expandAround({x:-880,z:-1060});
      let pick;
      const dry=(x,z)=>{const t=g.terrain(x,z);return t.edge>5&&!t.wet&&!t.surface
        &&t.road>7&&t.h<8&&!g.atBuilding({x,z},1.6);};
      for(let x=-961.5;x<-780&&!pick;x+=32){
        for(let z=-1144.5;z<-945;z++){
          if([-4,-2,0,2,4,6].every(dx=>[-4,0,4].every(dz=>dry(x+dx,z+dz)))){pick={x,z};break;}
        }
      }
      if(!pick)throw Error('no open test field');
      w.player.x=pick.x-2.4;w.player.z=pick.z;w.player.angle=Math.PI*.5;
      map.updateWorld();
      grass.igniteGrass();
      if(w.supplies.wood!==2||w.fires.length!==1)throw Error('game ignition failed');
      w.state='paused';
      const [f]=w.fires;
      return {x:f.x,z:f.z,k:'grass-ash:'+g.cell(f.x,f.z)};
    }""")
    away=page.evaluate("""(origin)=>{
      const{w,grass,map,g,save}=proof;
      const first=map.chunks.size;
      w.player.x=48000;w.player.z=63000;map.updateWorld();
      g.pruneRegion(w.player);
      for(let i=0;i<27;i++){w.elapsed+=.73;grass.updateBrushes();}
      const keys=[...map.collected].filter(k=>k.startsWith('grass-ash:'));
      save.save();
      const f=w.fires[0];
      return {count:keys.length,offscreen:!map.chunks.has(Math.floor(origin.x/32)+','+Math.floor(origin.z/32)),
        crossed:keys.some(k=>Number(k.slice(10).split(',')[0])>=(Math.floor(origin.x/32)+1)*32),active:f.cells.length,first};
    }""",start)
    assert away["offscreen"] and away["crossed"] and away["count"]>240,away
    assert away["active"]<240,away
    print("PASS fire persisted across unloaded chunk boundary:",away,flush=True)
    page.evaluate("()=>proof.save.flushSaveQueue()")
    page.reload()
    page.get_by_text("ПРОДОЛЖИТЬ",exact=True).click()
    page.wait_for_selector("#hud")
    attach()
    result=page.evaluate("""(origin)=>{
      const {w,g,map,grass}=proof;
      w.state='paused';
      const early=map.collected.has(origin.k),pending=grass.grassRecoveryRecords().length;
      w.player.x=origin.x-3;w.player.z=origin.z;map.updateWorld();grass.updateBrushes();
      const loaded=map.chunks.has(Math.floor(origin.x/32)+','+Math.floor(origin.z/32));
      w.weatherIndex=1;w.front=1;w.elapsed+=430;
      for(let i=0;i<40;i++)grass.updateBrushes();
      grass.flushTrampledGrass();
      const flatKey=origin.k.replace('ash','flat'),flat=map.collected.has(flatKey),ash=map.collected.has(origin.k);
      w.elapsed+=80;
      for(let i=0;i<40;i++)grass.updateBrushes();
      grass.flushTrampledGrass();
      return {early,pending,loaded,flat,ash,regrown:!map.collected.has(origin.k)&&!map.collected.has(flatKey)};
    }""",start)
    assert result["pending"]>240 and result["early"] and result["loaded"],result
    assert result["flat"] and not result["ash"] and result["regrown"],result
    assert not errors,errors
    print("PASS reload retained ash, rain-age advanced it to flattened then standing grass",flush=True)
    browser.close()
