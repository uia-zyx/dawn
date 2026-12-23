"""Real mobile Chromium input test: native touch points, no keyboard input in play.
Run after npm run build:next. Emulated phone, not a physical iOS/Android GPU."""
from pathlib import Path
from urllib.parse import urlparse
import os, mimetypes, shutil, math
from playwright.sync_api import sync_playwright
from episode_fixture import raw_save
bundle=Path(os.environ.get("DAWN_NEXT_DIST",Path(__file__).resolve().parents[1]/"dist-next"))
screens=Path(os.environ.get("DAWN_MOBILE_SHOTS","/tmp/dawn-mobile-shots"))
screens.mkdir(parents=True,exist_ok=True)
with sync_playwright() as a:
 b=a.chromium.launch(executable_path=os.environ.get("DAWN_CHROMIUM",shutil.which("chromium")),args=["--enable-unsafe-swiftshader"])
 p=b.new_page(offline=True,viewport={"width":390,"height":844},screen={"width":390,"height":844},
              is_mobile=True,has_touch=True,device_scale_factor=2)
 p.set_default_timeout(100000)
 errors=[];p.on("pageerror",lambda e:errors.append(str(e)))
 def serve(r):
  path=urlparse(r.request.url).path.lstrip('/') or 'index.html';f=bundle/path
  if not f.is_file():return r.fulfill(status=404,body='not found: '+path)
  r.fulfill(path=f,content_type=mimetypes.guess_type(str(f))[0] or 'application/octet-stream')
 p.route("http://localhost/**",serve)
 p.add_init_script('''localStorage.setItem("ds.shadows","false");localStorage.setItem("ds.quality","auto");localStorage.setItem("ds.grain","false");
 if(sessionStorage.fixture){const s=JSON.parse(sessionStorage.fixture);s.savedRevision=Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1;localStorage.setItem("ds.save.2",JSON.stringify(s));sessionStorage.removeItem("fixture");}
 ''')
 cdp=p.context.new_cdp_session(p)
 def touch(kind,points):
  cdp.send("Input.dispatchTouchEvent",{"type":kind,"touchPoints":[{"x":x,"y":y,"id":i} for i,x,y in points]})
 def move_hold(dx,dy,ms=1600,action=None):
  box=p.locator(".touch-stick").bounding_box()
  x,y=box["x"]+box["width"]/2,box["y"]+box["height"]/2
  touch("touchStart",[(0,x,y)])
  touch("touchMove",[(0,x+dx*box["width"]*.39,y+dy*box["height"]*.39)])
  try:
   if action:action()
   p.wait_for_timeout(ms)
  finally:touch("touchEnd",[])
 def tap(label):p.get_by_role("button",name=label,exact=True).tap()
 def start():
  p.locator("#start").tap()
  p.wait_for_selector(".touch-stick")
  p.wait_for_function("document.querySelector('#game')?.dataset.rendererStatus==='webgl'")
 def load(s):
  p.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)",s);p.reload();start()
 def saved_position():
  tap("Пауза")
  s=raw_save(p);p.locator("#start").tap();p.wait_for_selector(".touch-stick")
  return s["player"]["x"],s["player"]["z"]
 def bounds():
  bad=p.locator(".touch-controls button:visible").evaluate_all("""buttons=>buttons.filter(b=>{const r=b.getBoundingClientRect();return r.left<-.5||r.top<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5||r.width<43||r.height<43}).map(b=>b.textContent)""")
  assert not bad,bad
 p.goto("http://localhost/?renderer=webgl")
 p.locator(".seed input").fill("dawn");start()
 assert p.evaluate("matchMedia('(pointer:coarse)').matches && navigator.maxTouchPoints>0")
 assert p.evaluate("document.documentElement.classList.contains('touch-device')")
 # Mobile menu and peaceful game expose goal/actions, without gun buttons.
 assert p.get_by_role("button",name="Действие",exact=True).is_visible()
 assert not p.get_by_role("button",name="Огонь; потяните для прицеливания",exact=True).count()
 p.screenshot(path=screens/"mobile-city-portrait.png",scale="css")
 s=raw_save(p);s.pop("episode",None)
 stop=s["waypoints"][0]
 s["player"].update(x=stop["x"],z=stop["z"]+11,car=-1,hp=100,invincible=100)
 car=s["cars"][0];car.update(x=stop["x"]+3,z=stop["z"]+12,angle=0,fuel=100,hp=160)
 s.update(cars=[car],people=[],zombies=[],floor=1,lift=0,dayTime=14)
 load(s);bounds()
 torch=p.get_by_role("button",name="Фонарик",exact=True)
 assert torch.get_attribute("aria-pressed")=="false"
 torch.tap();assert torch.get_attribute("aria-pressed")=="true"
 torch.tap();assert torch.get_attribute("aria-pressed")=="false"
 print("PASS touch flashlight toggle",flush=True)
 # The camera reticle responds to a touch on the game but doesn't fire.
 before=p.locator("#ammo").inner_text()
 p.touchscreen.tap(205,350);p.wait_for_timeout(350)
 assert p.locator("#ammo").inner_text()==before,("aim consumed ammunition",before,p.locator("#ammo").inner_text())
 aim=p.locator("#crosshair").evaluate("(el)=>[parseFloat(el.style.left),parseFloat(el.style.top)]")
 assert abs(aim[0]-205)<2 and abs(aim[1]-350)<2,aim
 tap("Огонь; потяните для прицеливания")
 p.wait_for_function("(old)=>document.querySelector('#ammo').innerText !== old",arg=before)
 print("PASS touch aiming and shooting",before,p.locator("#ammo").inner_text(),flush=True)
 pos=saved_position();move_hold(0,1,1600)
 moved=saved_position();assert moved[1]-pos[1]>.6,("joystick failed",pos,moved)
 p.wait_for_timeout(750)
 after=saved_position();assert math.dist(moved,after)<.15,("joystick stuck",moved,after)
 print("PASS joystick moves and releases",pos,moved,after,flush=True)
 tap("Дополнительные действия")
 assert p.locator(".touch-extra").is_visible()
 assert p.locator(".touch-extra").get_by_role("button",name="Рюкзак",exact=True).is_visible()
 p.locator(".touch-extra").get_by_role("button",name="Рюкзак",exact=True).tap()
 p.get_by_text("Рюкзак",exact=True).wait_for()
 # Modal opens without keyboard; close via explicit button (name may vary).
 modal=p.locator("#modal");buttons=modal.locator("button")
 captions=buttons.all_inner_texts()
 close=next((x for x in captions if x in ("Назад","Закрыть","Выйти")),None)
 assert close,captions
 modal.get_by_role("button",name=close,exact=True).tap()
 p.wait_for_selector(".touch-stick")
 tap("Карта");p.wait_for_selector(".atlas")
 header=p.locator(".atlas header").inner_text()
 tap("Приблизить карту");p.wait_for_function("(h)=>document.querySelector('.atlas header').innerText!==h",arg=header)
 # Map pinch zoom and pan with two native touch points.
 header=p.locator(".atlas header").inner_text()
 touch("touchStart",[(0,155,360)]);touch("touchStart",[(0,155,360),(1,235,360)])
 touch("touchMove",[(0,110,360),(1,280,360)]);touch("touchEnd",[])
 p.wait_for_function("(h)=>document.querySelector('.atlas header').innerText!==h",arg=header)
 p.screenshot(path=screens/"mobile-map.png",scale="css");tap("Закрыть карту")
 p.wait_for_selector(".touch-stick");bounds()
 # Real vehicle interaction and native touch throttle/brake/exit.
 load(s);tap("Действие");p.wait_for_selector("#carHealth")
 p.wait_for_selector('button[aria-label="Руль и газ"]')
 move_hold(0,-1,2400)
 tap("Пауза");driven=raw_save(p);assert driven["player"]["car"]>=0
 assert math.dist((driven["player"]["x"],driven["player"]["z"]),(car["x"],car["z"]))>.6
 p.locator("#start").tap();p.wait_for_selector(".touch-stick")
 box=p.get_by_role("button",name="Тормоз",exact=True).bounding_box()
 touch("touchStart",[(0,box["x"]+box["width"]/2,box["y"]+box["height"]/2)])
 p.wait_for_timeout(750);touch("touchEnd",[])
 p.screenshot(path=screens/"mobile-driving-portrait.png",scale="css")
 tap("Выйти из машины");p.wait_for_selector("#carHealth",state="hidden")
 print("PASS touch car enter, drive, brake, exit; map and inventory",flush=True)
 p.set_viewport_size({"width":844,"height":390});p.wait_for_timeout(1000)
 bounds();p.screenshot(path=screens/"mobile-landscape.png",scale="css")
 # No touch controls are displayed while paused.
 tap("Пауза");assert not p.locator(".touch-controls").count()
 assert not errors,errors
 print("PASS responsive portrait and landscape, zero page errors",flush=True)
 b.close()
