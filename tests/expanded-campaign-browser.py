"""Real Next/WebGL story side cases: seeded saves avoid claiming the thousand-km journey was played."""
import json, mimetypes, os, re, math
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
ROOT=Path(os.environ["DAWN_DIST"])
BASE={"version":2,"layout":4,"seed":"dawn","player":{"x":1,"z":2,"angle":0,"hp":100,"step":0,"stamina":100,"meds":2,"car":-1,"invincible":60},"cars":[],"choices":[True]*13,"ending":"","weapons":[[12,None],[30,150],[6,42],[5,35],[1,24],[1,16]],"currentWeapon":0,"elapsed":9,"dayTime":12,"kills":0,"wave":0,"waveTime":0,"weatherIndex":0,"weatherTime":999,"generated":[],"destroyed":[],"collected":["roadstory:four-mugs:a"],"people":[],"zombies":[],"drops":[],"supplies":{"water":4,"food":4,"wood":10,"parts":3,"bandages":2,"fuel":1,"molotov":2},"groundWetness":0,"spawnTime":100,"fires":[]}
def run():
  with sync_playwright() as a:
    b=a.chromium.launch(executable_path=os.environ.get("DAWN_CHROMIUM","/tmp/dawn-browser/chrome-headless-shell-linux64/chrome-headless-shell"),args=["--no-sandbox","--enable-unsafe-swiftshader","--mute-audio"])
    p=b.new_page(offline=True,viewport={"width":800,"height":580});p.set_default_timeout(240000)
    errors=[];p.on("pageerror",lambda e: errors.append(str(e)))
    p.on("console",lambda m:errors.append(m.text[:2500]) if m.type=="error" or "Unable to compile effect" in m.text else None)
    def serve(r):
      f=ROOT/(urlparse(r.request.url).path.removeprefix("/next/").lstrip("/") or "index.html")
      r.fulfill(path=f,content_type=mimetypes.guess_type(str(f))[0] or "application/octet-stream") if f.is_file() else r.fulfill(status=404,body="not found: "+str(f))
    p.route("http://localhost/**",serve)
    p.add_init_script('localStorage.setItem("ds.shadows","false");localStorage.setItem("ds.quality","low");localStorage.setItem("ds.grain","false");if(sessionStorage.fixture){const f=JSON.parse(sessionStorage.fixture);f.savedRevision=Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1;localStorage.setItem("ds.save.2",JSON.stringify(f));sessionStorage.removeItem("fixture")}else if(!localStorage.getItem("ds.save.2")){const f='+json.dumps(BASE)+';f.savedRevision=Date.now();localStorage.setItem("ds.save.2",JSON.stringify(f));}')
    def ready():
      p.get_by_text("ПРОДОЛЖИТЬ",exact=True).click(); p.wait_for_selector("#hud");p.wait_for_function("document.querySelector('#game').dataset.rendererStatus==='webgl'",polling=500)
    def read(): return p.evaluate("JSON.parse(localStorage.getItem('ds.save.2'))")
    def load(s):
      p.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)",s);p.reload();ready()
    def place(s,pt):
      s["floor"]=1;s["lift"]=0;s["people"]=[];s["zombies"]=[]
      s["player"].update(x=pt["x"],z=pt["z"],car=-1)
    def discover(s,index,title):
      target=s["expeditionWaypoints"][index][-1];place(s,target)
      s["journey"].update(choices=[True]*index,stage=2)
      s["collected"].append("field:solved:remote:"+str(index));load(s)
      p.keyboard.press("q");p.get_by_role("button",name="Побочное дело: "+title,exact=True).click()
      info=p.get_by_text("Бирюзовая метка на мини-карте.",exact=False).inner_text()
      x,z=map(int,re.search(r"X (-?\d+) Z (-?\d+)",info).groups())
      assert 5<=math.hypot(target["x"]-x,target["z"]-z)<36
      p.get_by_role("button",name="Отметить в журнале",exact=True).click()
      s=read();place(s,{"x":x,"z":z});load(s);p.keyboard.press("e");p.get_by_role("heading",name=title,exact=True).wait_for()
      return s
    def shot(name):
      if os.getenv("DAWN_STORY_SHOTS"):p.screenshot(path=str(Path(os.environ["DAWN_STORY_SHOTS"])/name))
    p.goto("http://localhost/next/?renderer=webgl",wait_until="domcontentloaded");ready()
    # Explicit pause saves the initial real world route.
    p.keyboard.press("Escape");p.get_by_text("ПРОДОЛЖИТЬ",exact=True).wait_for();p.keyboard.press("Escape")
    p.wait_for_function("JSON.parse(localStorage.getItem('ds.save.2')).expeditionWaypoints?.length===72")
    start=read()
    first=discover(start,1,"Мокрая ведомость")
    p.get_by_role("button",name="Проверить на месте",exact=True).click()
    panel=p.locator(".field-panel")
    panel.get_by_role("button",name="Сверить находки",exact=True).click()
    assert "Нужны все подходящие" in panel.locator("div[role=status]").inner_text()
    for title in ["Квитанция","Записка учительницы"]:
      card=panel.locator(".field-evidence section").filter(has_text=title)
      card.locator("button").click();card.locator("input").check()
    panel.get_by_role("button",name="Сверить находки",exact=True).click();panel.wait_for(state="hidden")
    solved=read();assert "roadstory:wet-register:ready" in solved["collected"] and len(solved["journey"]["choices"])==1
    # Reload with actual saved result (without injecting a new fixture).
    p.reload();ready();p.keyboard.press("e")
    p.get_by_role("button",name="Оставить обезличенный маршрут в атласе",exact=True).wait_for()
    shot("wet-register.png")
    p.get_by_role("button",name="Оставить обезличенный маршрут в атласе",exact=True).click()
    result=read();assert "roadstory:wet-register:b" in result["collected"] and len(result["journey"]["choices"])==1
    p.get_by_role("button",name="Продолжить путь",exact=True).click()
    second=discover(result,4,"Очередь без хозяина")
    p.get_by_role("button",name="Проверить на месте",exact=True).click();panel=p.locator(".field-panel")
    panel.get_by_role("button",name="Отметить выдачу",exact=True).click()
    assert "Не в таком порядке" in panel.locator("div[role=status]").inner_text()
    for name in ["Пересчитать хлеб","Спросить число людей","Отметить выдачу"]:panel.get_by_role("button",name=name,exact=True).click()
    panel.wait_for(state="hidden")
    p.get_by_text("Из журнала: Обезличенный маршрут",exact=False).wait_for()
    p.get_by_text("Общий атлас подтвердил число людей",exact=False).wait_for()
    shot("bread-queue.png")
    p.get_by_role("button",name="Разделить остаток поровну · +1 · еда",exact=True).click()
    finished=read();assert "roadstory:bread-queue:b" in finished["collected"] and "roadstory:bread-queue:linked" in finished["collected"]
    assert finished["supplies"]["food"]==second["supplies"]["food"]+1 and len(finished["journey"]["choices"])==4
    p.reload();ready();p.keyboard.press("e")
    assert not p.get_by_role("button",name="Разделить остаток поровну · +1 · еда",exact=True).count()
    p.keyboard.press("j");p.get_by_text("Связь с более ранним делом",exact=False).wait_for()
    assert read()["supplies"]["food"]==finished["supplies"]["food"] and not errors,errors
    print("PASS real WebGL, two authored cases, incorrect evidence/sequence, puzzle saved after reload, earlier choice linked bonus stable once, optional main choices unchanged",flush=True)
    b.close()
if __name__=="__main__":run()
