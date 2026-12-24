"""Real production WebGL, multi-stage authored operation at main post 1.
Earlier journey and position are prepared from a real save, not claimed played."""
import json,mimetypes,os,re,runpy
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
ROOT=Path(os.environ["DAWN_DIST"])
BASE=runpy.run_path(str(Path(__file__).with_name("expanded-campaign-browser.py")),run_name="fixture")["BASE"]
with sync_playwright() as a:
 b=a.chromium.launch(executable_path=os.environ.get("DAWN_CHROMIUM","/tmp/dawn-browser/chrome-headless-shell-linux64/chrome-headless-shell"),args=["--no-sandbox","--enable-unsafe-swiftshader","--mute-audio"])
 p=b.new_page(offline=True,viewport={"width":800,"height":580});p.set_default_timeout(240000)
 errors=[];p.on("pageerror",lambda e:errors.append(str(e)))
 p.on("console",lambda m:errors.append(m.text[:2500]) if m.type=="error" or "Unable to compile effect" in m.text else None)
 def serve(r):
  f=ROOT/(urlparse(r.request.url).path.removeprefix("/next/").lstrip("/") or "index.html")
  r.fulfill(path=f,content_type=mimetypes.guess_type(str(f))[0] or "application/octet-stream") if f.is_file() else r.fulfill(status=404,body="not found: "+str(f))
 p.route("http://localhost/**",serve)
 p.add_init_script('localStorage.setItem("ds.shadows","false");localStorage.setItem("ds.quality","low");localStorage.setItem("ds.grain","false");if(sessionStorage.fixture){const f=JSON.parse(sessionStorage.fixture);f.savedRevision=Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1;localStorage.setItem("ds.save.2",JSON.stringify(f));sessionStorage.removeItem("fixture")}else if(!localStorage.getItem("ds.save.2")){const f='+json.dumps(BASE)+';f.savedRevision=Date.now();localStorage.setItem("ds.save.2",JSON.stringify(f));}')
 def read():return p.evaluate("JSON.parse(localStorage.getItem('ds.save.2'))")
 def click(name):p.get_by_role("button",name=name,exact=True).click()
 def ready():
  p.wait_for_selector("#start");assert "ПРОДОЛЖИТЬ" in p.locator("#start").inner_text()
  p.locator("#start").click();p.wait_for_selector("#hud")
  p.wait_for_function("document.querySelector('#game').dataset.rendererStatus==='webgl'",polling=500)
 def load(s,pt):
  s["player"].update(**pt,car=-1);s["floor"]=1;s["lift"]=0;s["people"]=[];s["zombies"]=[]
  p.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)",s);p.reload();ready()
 def target():
  p.keyboard.press("j")
  line=p.get_by_text("Следующее действие [E]:",exact=False).inner_text()
  x,z=map(int,re.search(r"Следующее действие \[E\]:[^\n]*X (-?\d+) Z (-?\d+)",line).groups())
  click("Вернуться");return {"x":x,"z":z}
 def shot(name):
  if os.environ.get("DAWN_STORY_SHOTS"):p.screenshot(path=str(Path(os.environ["DAWN_STORY_SHOTS"])/name))
 p.goto("http://localhost/next/?renderer=webgl",wait_until="domcontentloaded");ready()
 p.keyboard.press("Escape");p.wait_for_selector("#menu");p.keyboard.press("Escape")
 s=read();assert len(s["expeditionWaypoints"])==72
 post=s["expeditionWaypoints"][1][-1];s["journey"].update(choices=[True],stage=2);load(s,post)
 first=target();load(s,first);p.keyboard.press("e")
 p.wait_for_function("document.querySelector('#message')?.textContent.includes('Ведомость содержит адреса')")
 carrying=read()
 assert "exp-op:1:0" in carrying["collected"] and "exp-cargo:1" in carrying["collected"] and len(carrying["journey"]["choices"])==1
 second=target();load(carrying,second);p.keyboard.press("e")
 panel=p.locator(".field-panel")
 panel.get_by_role("button",name="Сверить находки",exact=True).click()
 assert "Нужны все подходящие" in panel.locator("div[role=status]").inner_text()
 for title in ["Копия браслета","Журнал перевозки"]:
  card=panel.locator(".field-evidence section").filter(has_text=title);card.locator("button").click();card.locator("input").check()
 shot("main-evidence-verified.png")
 panel.get_by_role("button",name="Сверить находки",exact=True).click();panel.wait_for(state="hidden")
 proof=read()
 assert "exp-op:1:1" in proof["collected"] and "exp-cargo:1" in proof["collected"] and len(proof["journey"]["choices"])==1
 third=target();load(proof,third);p.keyboard.press("e")
 p.wait_for_function("document.querySelector('#message')?.textContent.includes('Нина принимает только проверенные связи')")
 delivered=read()
 assert "field:solved:remote:1" in delivered["collected"] and "exp-op:1:2" in delivered["collected"] and "exp-cargo:1" not in delivered["collected"]
 assert len(delivered["journey"]["choices"])==1
 load(delivered,post);p.keyboard.press("q")
 p.get_by_role("button",name="Побочное дело: Мокрая ведомость",exact=True).wait_for()
 shot("main-post-resolved.png")
 click("Передать адрес Нине")
 complete=read();assert len(complete["journey"]["choices"])==2 and complete["journey"]["choices"][-1]
 assert not errors,errors
 print("PASS real main operation recover + saved cargo + wrong/correct evidence + delivery, three physical targets and original main/optional branch available; choices advance only when chosen",flush=True)
 b.close()
