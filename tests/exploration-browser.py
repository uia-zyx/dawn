"""Actual discovery, radio tuning, decision and save/reload regression in Chromium."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

url=os.getenv("DAWN_DEV_URL","http://127.0.0.1:5185/")
out=Path(os.getenv("DAWN_EXPLORATION_SHOTS","/tmp/dawn-exploration-shots"))
out.mkdir(exist_ok=True,parents=True)
with sync_playwright() as api:
    browser=api.chromium.launch(executable_path=os.getenv("DAWN_CHROMIUM"),
         args=["--enable-unsafe-swiftshader","--no-sandbox"])
    page=browser.new_page(viewport={"width":1280,"height":864})
    page.set_default_timeout(65000)
    js=[]
    page.on("pageerror",lambda e:js.append(str(e)))
    page.add_init_script('localStorage.setItem("ds.shadows","false")')
    page.goto(url)
    page.locator(".seed input").fill("dawn")
    page.locator("#start").click()
    page.wait_for_selector("#hud")
    def attach():
        page.evaluate("""async()=>window.proof={
          exp:await import('/src/systems/exploration.ts'),plan:await import('/src/config/exploration.ts'),
          w:(await import('/src/engine/state.ts')).world,g:await import('/src/engine/region.ts'),
          map:await import('/src/engine/world.ts'),save:await import('/src/systems/save.ts'),
          core:await import('/src/systems/radio.ts'),cam:await import('/src/engine/camera.ts')}""")
    attach()
    assert page.evaluate('()=>proof.w.episode.step===0&&!!proof.core.goal()&&proof.w.discoveries.length===0')
    source=page.evaluate("""()=>{
      const{plan,w,g,map,cam,exp}=proof;w.episode=null;
      w.player.car=null;w.player.invincible=600;w.floor=1;w.lift=0;w.zombies=[];w.people=[];
      w.dayTime=13.1;w.front=0;w.weatherIndex=0;
      g.expandAround({x:-880,z:-1000});
      const clear=p=>{
        if(g.atBuilding(p,1.9))return false;
        const t=g.terrain(p.x,p.z);
        return t.edge>2.6&&!t.wet&&t.h<30&&!t.campPath&&t.road>4.8&&
          (!t.surface||["park","parkPath","plaza","courtyard"].includes(t.surface));
      };
      for(let a=-19;a<-12;a++)for(let b=-21;b<-15;b++){
        const d=plan.planDiscovery(w.seed,a,b,clear);
        if(d?.kind!=="signal")continue;
        w.player.x=d.x-.9;w.player.z=d.z;w.player.angle=Math.PI*.5;
        map.updateWorld();cam.updateCamera(0,true);
        if(exp.nearbyExploration())return d;
      }
    }""")
    assert source and source["kind"]=="signal",source
    page.screenshot(path=out/"exploration-field.png")
    page.keyboard.press("e")
    page.get_by_text("Записка · Голос на короткой волне",exact=True).wait_for()
    page.get_by_text("Тест канала",exact=False).wait_for()
    page.screenshot(path=out/"exploration-note.png")
    page.get_by_role("button",name="Закрыть",exact=True).last.click()
    target=page.evaluate("""d=>{
      const{w,map,exp,cam}=proof;
      w.player.x=d.destination.x-.85;w.player.z=d.destination.z;
      map.updateWorld();cam.updateCamera(0,true);
      return exp.nearbyExploration()?.label;
    }""",source)
    assert target and "приёмник" in target,target
    page.keyboard.press("e")
    page.get_by_text("Полевой приёмник",exact=True).wait_for()
    frequency=page.evaluate("i=>proof.plan.dialFrequency(i)",source["variant"])
    slider=page.get_by_role("slider",name="Частота")
    slider.press("Home")
    while int(slider.input_value())+10<=frequency:
        page.get_by_role("button",name="+1 МГц",exact=True).click()
    while int(slider.input_value())<frequency:
        page.get_by_role("button",name="+0,1 МГц",exact=True).click()
    page.screenshot(path=out/"exploration-radio.png")
    page.get_by_role("button",name="Поймать сигнал",exact=True).click()
    page.get_by_role("button",name="Сохранить сообщение",exact=True).click()
    page.get_by_role("button",name="Продолжить путь",exact=True).click()
    page.evaluate("()=>proof.save.flushSaveQueue()")
    page.reload()
    page.get_by_text("ПРОДОЛЖИТЬ",exact=True).click()
    page.wait_for_selector("#hud")
    attach()
    assert page.evaluate("id=>proof.w.discoveries.some(d=>d.id===id&&d.state===1)",source["id"])
    page.keyboard.press("j")
    page.get_by_role("button",name="Полевая тетрадь · 1",exact=True).click()
    page.get_by_role("button",name="Голос на короткой волне · завершено",exact=True).click()
    page.get_by_text("Итог: Проверено",exact=False).wait_for()
    page.screenshot(path=out/"exploration-journal.png")
    assert not js,js
    print("PASS campaign opening and world discovery → read → radio tuning → decision → reload → journal",flush=True)
    browser.close()
