"""Actual Chromium save/recovery with simulated travel and local quota failure."""
import json
import os
from statistics import median
from playwright.sync_api import sync_playwright

url=os.getenv("DAWN_DEV_URL","http://127.0.0.1:5189/")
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
    page.wait_for_function("()=>!!localStorage.getItem('ds.save.2')")
    original=page.evaluate("()=>JSON.parse(localStorage['ds.save.2'])")
    original["player"].update(hp=9999,stamina=-20,car=98765)
    original["cars"]=[dict(x=700,z=800,angle=0,hp=9999,maxHp=160,color=5404432,speed=0,vx=0,vz=0,hitCD=0,fuel=63)]
    with page.expect_file_chooser() as pick:
        page.evaluate("async()=>{const {importSave}=await import('/src/systems/save.ts');importSave()}")
    pick.value.set_files({"name":"legacy-dawn.json","mimeType":"application/json","buffer":json.dumps(original).encode()})
    page.wait_for_load_state("load")
    page.get_by_text("ПРОДОЛЖИТЬ",exact=True).click()
    page.wait_for_selector("#hud")
    page.evaluate("""async()=>window.proof={
      save:await import('/src/systems/save.ts'),s:await import('/src/systems/entityStream.ts'),
      h:await import('/src/systems/persistence.ts'), journal:await import('/src/systems/saveJournal.ts'),
      w:(await import('/src/engine/state.ts')).world}""")
    assert page.evaluate("()=>{const {player}=proof.w;return player.hp===100&&player.stamina>=0&&!player.car}")
    print("PASS browser imports corrupted legacy values safely and continues",flush=True)
    stats=page.evaluate("""()=>{
      const{w,s,h,save}=proof;
      w.state='paused';s.resetEntityStream();w.cars=[];w.people=[];w.zombies=[];h.restoreHorde([]);
      w.pet={name:'Барс',x:52,z:68,angle:0,step:12,hp:79,waiting:true};
      const seed={angle:0,hp:41,maxHp:160,color:5413392,speed:0,vx:0,vz:0,hitCD:0,fuel:63};
      const saveWrite=Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,v){
        if(k==='ds.save.2')throw new DOMException('simulated quota','QuotaExceededError');
        return saveWrite.call(this,k,v);
      };
      const ticks=[];
      for(let leg=0;leg<100;leg++){
        w.player.x=leg*5000;w.player.z=0;w.journey.driven=leg*5000;
        for(let i=0;i<20;i++){
          const x=w.player.x+i,z=i;
          w.cars.push({...seed,x,z});
          w.people.push({x,z,id:100000+leg*20+i,angle:0,hp:23,step:0,hostile:true,follow:false,cooldown:0});
          h.parkedHorde.archive({x,z,angle:0,hp:0,step:0,type:'normal',flash:0,speed:0,radius:.4,
            attack:0,kx:0,kz:0,dead:true,fallenAt:1,settled:true});
        }
        s.streamEntities(true);save.save();
        ticks.push({...save.saveStats,n:s.entityStreamStats()});
      }
      w.player.x=500000;w.journey.driven=500000;s.streamEntities(true);save.save();
      return ticks;
    }""")
    assert max(n["n"]["cars"] for n in stats)==20
    assert max(n["n"]["people"] for n in stats)==20
    assert stats[-1]["parked"]>5900 and stats[-1]["journal"]
    tail=stats[20:]
    print("PASS 500km synthetic path, 6000 records over 100 checkpoints, hot sizes:",
          min(t["hotChars"] for t in tail),max(t["hotChars"] for t in tail),
          "p50 ms",round(median(t["buildMs"] for t in tail),3),
          "p95 ms",round(sorted(t["buildMs"] for t in tail)[75],3),"max dirty cells",max(t["dirtyCells"] for t in tail),flush=True)
    page.evaluate("()=>proof.save.flushSaveQueue()")
    before=page.evaluate("""async()=>{const s=await proof.journal.loadJournal('ds.save.2');
      return [s.raw.player.x,s.raw.cars.length,s.raw.people.length,s.raw.restingPacked.length]}""")
    assert before==[500000,2000,2000,2000],before
    page.evaluate("""()=>{
      const {w,save}=proof;w.player.x=501234;
      const prior=IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put=function(...args){
        const ret=prior.apply(this,args);
        if(args[1]==='ds.save.2'){this.transaction.abort();}
        return ret;
      };
      save.save();
    }""")
    page.evaluate("()=>proof.save.flushSaveQueue()")
    saved_x=page.evaluate("""async()=>{const s=await proof.journal.loadJournal('ds.save.2');return s.raw.player.x}""")
    assert saved_x==500000,saved_x
    print("PASS interrupted IndexedDB transaction kept the prior checkpoint",flush=True)
    page.reload()
    page.get_by_text("ПРОДОЛЖИТЬ",exact=True).click()
    page.wait_for_selector("#hud")
    recovered=page.evaluate("""async()=>{
      const {world:w}=await import('/src/engine/state.ts'),
            e=await import('/src/systems/entityStream.ts'),
            h=await import('/src/systems/persistence.ts');
      w.state='paused';
      const profile={x:w.player.x,pet:w.pet,travel:w.journey.driven};
      w.player.x=0;w.player.z=0;
      e.streamEntities(true);h.streamHorde();
      return {...profile,car:w.cars.find(c=>c.x===0&&c.z===0),
        person:w.people.find(p=>p.id===100000),corpse:w.zombies.find(z=>z.x===0&&z.z===0)};
    }""")
    assert recovered["x"]==500000 and recovered["travel"]==500000,recovered
    assert recovered["pet"]["hp"]==79 and recovered["pet"]["name"]=="Барс"
    assert recovered["car"]["fuel"]==63 and recovered["car"]["hp"]==41
    assert recovered["person"]["hp"]==23 and recovered["person"]["hostile"]
    assert recovered["corpse"]["dead"] and recovered["corpse"]["hp"]==0
    assert not errors,errors
    print("PASS reload restored changed car/NPC, zombie corpse, pet and journey after storage failure",flush=True)
    browser.close()
