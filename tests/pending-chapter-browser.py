"""Real production WebGL: crossing a chapter boundary queues its film before the result panel."""
import json,mimetypes,os,runpy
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
 def cp():return p.evaluate("JSON.parse(localStorage.getItem('ds.checkpoint.1'))")
 def click(name):p.get_by_role("button",name=name,exact=True).click()
 def continue_game():
  p.wait_for_function("document.querySelector('#start')||document.querySelector('#film')",timeout=120000)
  if p.locator("#start").is_visible():
   label=p.locator("#start").inner_text();print("CONTINUE MENU",repr(label),"errors",errors,flush=True)
   assert "ПРОДОЛЖИТЬ" in label,label
   p.locator("#start").click()
 def native():p.wait_for_function("document.querySelector('#game').dataset.rendererStatus==='webgl'",polling=500)
 def load(s):p.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)",s);p.reload();continue_game();p.wait_for_selector("#hud");native()
 p.goto("http://localhost/next/?renderer=webgl",wait_until="domcontentloaded");continue_game();p.wait_for_selector("#hud");native()
 p.keyboard.press("Escape");p.wait_for_selector("#menu");p.keyboard.press("Escape")
 s=read();assert len(s["expeditionWaypoints"])==72
 # Seed a legitimate prior route state; actual post action and persistence
 # are not mocked. We do not claim that 23 remote posts were traversed here.
 target=s["expeditionWaypoints"][23][-1];s["player"].update(x=target["x"],z=target["z"],car=-1)
 s["floor"]=1;s["lift"]=0;s["people"]=[];s["zombies"]=[]
 s["journey"].update(choices=[True]*23,stage=2);s["collected"].append("field:solved:remote:23")
 load(s);p.keyboard.press("q");click("Сохранить общий канал")
 p.get_by_role("button",name="Дальше по маршруту",exact=True).wait_for()
 boundary=read();marker={"id":21,"mark":"expedition:24"};checkpoint=cp()
 assert boundary.get("pendingScene")==marker and len(boundary["journey"]["choices"])==24
 assert json.loads(checkpoint["core"])["pendingScene"]==marker and checkpoint["key"]=="expedition:24"
 print("PASS actual post advancement saved pending scene before result dismissal",flush=True)
 p.wait_for_function("""()=>new Promise(resolve=>{const r=indexedDB.open('keyval-store');r.onerror=()=>resolve(false);r.onsuccess=()=>{const q=r.result.transaction('keyval').objectStore('keyval').get('ds.save.2');q.onerror=()=>resolve(false);q.onsuccess=()=>resolve(q.result&&JSON.parse(q.result.core).pendingScene?.id===21)}})""")
 # Reload before clicking "next", then midway through scene: film restarts.
 p.reload();continue_game();p.get_by_role("heading",name="ГЛАВА II / БЕЛАЯ ЛИНИЯ",exact=True).wait_for();native()
 assert read()["pendingScene"]==marker
 p.reload();continue_game();p.get_by_role("heading",name="ГЛАВА II / БЕЛАЯ ЛИНИЯ",exact=True).wait_for();native()
 if os.environ.get("DAWN_STORY_SHOTS"):p.screenshot(path=str(Path(os.environ["DAWN_STORY_SHOTS"])/"chapter-reloaded.png"))
 p.keyboard.press("Escape");p.get_by_role("button",name="Вернуться",exact=True).wait_for()
 result=read();assert not result.get("pendingScene") and result["journey"]==boundary["journey"] and result["supplies"]==boundary["supplies"] and result["player"]["hp"]==boundary["player"]["hp"]
 assert cp()==checkpoint
 click("Вернуться");p.reload();continue_game();p.wait_for_selector("#hud");native()
 assert not p.locator("#film").count() and not read().get("pendingScene")
 assert not errors,errors
 print("PASS chapter boundary + reload mid-film + skip, journal resumes, no duplicate choices/supplies/HP, ordinary reload no replay",flush=True)
 b.close()
