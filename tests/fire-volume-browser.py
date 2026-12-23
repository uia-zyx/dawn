"""A real campfire inventory action in the shipped game, not a rendered mock-up.
Checks bounded live volume impostor meshes and saves gameplay screenshots."""
import os,shutil,json,mimetypes
from urllib.parse import urlparse
from pathlib import Path
from playwright.sync_api import sync_playwright
from episode_fixture import raw_save
bundle=Path(os.environ.get("DAWN_TEST_BUILD",Path(__file__).resolve().parents[1]/"dist/index.html"))
quality=os.environ.get("DAWN_FIRE_QUALITY","high")
next_dist=os.environ.get("DAWN_VISUAL_DIST")
with sync_playwright() as a:
 b=a.chromium.launch(executable_path=os.environ.get("DAWN_CHROMIUM",shutil.which("chromium")),args=["--enable-unsafe-swiftshader","--no-sandbox"])
 p=b.new_page(offline=True,viewport={"width":1280,"height":880});p.set_default_timeout(120000)
 errors=[];p.on("pageerror",lambda e:errors.append(str(e)))
 p.on("console",lambda m:errors.append(m.text[:2500]) if "Unable to compile effect" in m.text or "SHADER ERROR" in m.text else None)
 if next_dist:
  def serve(r):
   path=urlparse(r.request.url).path.lstrip("/") or "index.html";f=Path(next_dist)/path
   if not f.is_file():return r.fulfill(status=404,body="not found: "+path)
   r.fulfill(path=f,content_type=mimetypes.guess_type(str(f))[0] or "application/octet-stream")
  p.route("http://localhost/**",serve)
 else:p.route("http://localhost/",lambda r:r.fulfill(path=bundle,content_type="text/html"))
 p.add_init_script('''localStorage.setItem("ds.shadows","true");localStorage.setItem("ds.quality",QUALITY);localStorage.setItem("ds.grain","false");localStorage.setItem("ds.walkDirection","world");
 if(sessionStorage.fixture){const s=JSON.parse(sessionStorage.fixture);s.savedRevision=Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1;localStorage.setItem("ds.save.2",JSON.stringify(s));sessionStorage.removeItem("fixture");}
 '''.replace("QUALITY",json.dumps(quality)))
 p.goto("http://localhost/?renderer=webgl" if next_dist else "http://localhost/");p.locator(".seed input").fill("dawn");p.click("#start");p.wait_for_selector("#hud")
 s=raw_save(p);s.pop("episode",None)
 s["player"].update(x=-2064,z=-336,hp=100,invincible=100,stamina=100,car=-1)
 s.update(cars=[],people=[],zombies=[],floor=1,lift=0,dayTime=18.7,weatherIndex=0,weatherTime=999)
 s["supplies"]["wood"]=10
 p.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)",s);p.reload();p.click("#start")
 p.wait_for_function("document.querySelector('#game').dataset.rendererStatus==='webgl'")
 p.keyboard.press("i");p.get_by_role("button",name="Развести костёр",exact=False).click()
 # Leave inventory, then walk a few metres aside to reveal the campfire.
 if p.locator("#modal").is_visible():p.keyboard.press("Escape")
 p.wait_for_function("JSON.parse(document.querySelector('#game').dataset.fireVolumes||'{}').smoke>=1")
 p.keyboard.down("d");p.wait_for_timeout(650);p.keyboard.up("d")
 p.locator("#game").dispatch_event("wheel",{"deltaY":-450})
 p.wait_for_timeout(350)
 stats=p.evaluate("JSON.parse(document.querySelector('#game').dataset.fireVolumes)")
 caps=(30,28,12) if quality=="low" else (60,54,24)
 assert 1<=stats["flame"]<=caps[0] and 1<=stats["glow"]<=caps[1] and 1<=stats["smoke"]<=caps[2],stats
 if os.environ.get("DAWN_FIRE_SHOT"):p.screenshot(path=os.environ["DAWN_FIRE_SHOT"])
 p.keyboard.press("Escape");saved=raw_save(p);assert saved["fires"],saved.get("fires")
 assert not errors,errors
 print("PASS live campfire flame, ground glow and rising smoke",stats,flush=True)
 b.close()
