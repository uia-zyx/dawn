"""Actual built-game compact HUD, input, overlays and inventory on desktop/touch."""
from pathlib import Path
import os, shutil
from playwright.sync_api import sync_playwright
from episode_fixture import raw_save
html=Path(os.environ.get("DAWN_TEST_BUILD",Path(__file__).resolve().parents[1]/"dist/index.html"))
shots=Path(os.environ.get("DAWN_UI_SHOTS","/tmp/dawn-compact-ui"));shots.mkdir(parents=True,exist_ok=True)
with sync_playwright() as a:
 b=a.chromium.launch(executable_path=shutil.which("chromium"),args=["--enable-unsafe-swiftshader"])
 def page(width,height,mobile):
  p=b.new_page(offline=True,viewport={"width":width,"height":height},has_touch=mobile,is_mobile=mobile)
  p.set_default_timeout(100000);errors=[];p.on("pageerror",lambda e: errors.append(str(e)))
  p.route("http://localhost/",lambda r:r.fulfill(path=html,content_type="text/html"))
  p.add_init_script("""localStorage.setItem('ds.shadows','false');localStorage.setItem('ds.quality','low');localStorage.setItem('ds.grain','false');
  if(sessionStorage.fixture){const s=JSON.parse(sessionStorage.fixture);s.savedRevision=Math.max(Date.now()+1000,JSON.parse(localStorage.getItem('ds.save.2')||'{}').savedRevision||0)+1;localStorage.setItem('ds.save.2',JSON.stringify(s));sessionStorage.removeItem('fixture');}""")
  p.goto("http://localhost/");p.locator("#start").click();p.wait_for_function("document.querySelector('#wave')?.innerText.includes('У подъезда')")
  ready(p)
  return p,errors
 def ready(p):
  p.wait_for_function("document.querySelector('#game')?.dataset.rendererStatus==='webgl' && document.querySelector('#renderer-status')?.hidden===true",timeout=140000)
 def click(p,label):p.get_by_role("button",name=label,exact=True).click()
 def shot(p,name):
  p.wait_for_function("document.querySelector('#renderer-status')?.hidden===true",timeout=140000)
  p.screenshot(path=shots/(name+".png"),scale="css")
 def load(p,s):
  p.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)",s);p.reload();p.locator("#start").click();p.wait_for_selector("#ammoPanel");ready(p)
 def stats_containment(p):
  # Outer cards alone are insufficient: min-content tracks can overflow into the objective.
  bad=p.locator("#stats").evaluate("""card=>{const r=card.getBoundingClientRect();return [...card.querySelectorAll('.hud-meter,.hud-meter .label,.hud-meter-name,.hud-meter .label b,.hud-meter .bar,.hud-meter .fill,.hud-detail-toggle')].filter(e=>{const b=e.getBoundingClientRect();return b.left<r.left-.5||b.right>r.right+.5||b.top<r.top-.5||b.bottom>r.bottom+.5}).map(e=>({label:e.textContent,cls:e.className,box:e.getBoundingClientRect().toJSON(),card:r.toJSON()}));}""")
  assert not bad,bad
 def bounds(p):
  stats_containment(p)
  bad=p.locator(".touch-controls button:visible, #hud .hud-map-toggle:visible, #hud .hud-detail-toggle:visible").evaluate_all("""buttons=>buttons.filter(b=>{const r=b.getBoundingClientRect();return r.left<-.5||r.top<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5||r.width<43||r.height<43}).map(b=>({label:b.getAttribute('aria-label'),box:b.getBoundingClientRect().toJSON(),screen:[innerWidth,innerHeight]}))""")
  assert not bad,bad
  r=[p.locator(i).bounding_box() for i in ["#stats","#score","#hudRight"]]
  assert all(q and q["y"]+q["height"]<300 for q in r),r
  for x,y in zip(r,r[1:]):assert x["x"]+x["width"]<=y["x"]+1,(x,y)
 p,errors=page(1366,768,False)
 assert p.locator("#health").is_visible() and p.locator("#stamina").is_visible()
 click(p,"Скрыть мини-карту");assert p.locator("#map").is_hidden();click(p,"Показать мини-карту");assert p.locator("#map").is_visible()
 click(p,"Управление");assert p.locator("#hudHelp").is_visible();p.keyboard.press("Escape");assert not p.locator("#hudHelp").count() and p.locator("#hud").is_visible()
 click(p,"Карта");p.wait_for_selector(".atlas");p.keyboard.press("Escape");p.wait_for_selector("#hud")
 click(p,"Журнал");p.wait_for_selector("#modal");assert p.locator("#hud").is_hidden();click(p,"Закрыть окно");p.wait_for_selector("#hud")
 stats_containment(p);shot(p,"compact-city-desktop")
 s=raw_save(p);s.pop('episode',None);stop=s['waypoints'][0];s['player'].update(x=stop['x'],z=stop['z']+11,car=-1,hp=71,invincible=100);s['cars']=[];s['people']=[];s['zombies']=[];s['vitals'].update(hunger=65,water=58,rest=75,bleeding=False,temp=36.8);s['supplies'].update(wood=4,bandages=3,fuel=1,parts=2,molotov=2)
 load(p,s);assert p.locator("#hudVitalDetails").is_hidden();click(p,"Состояние персонажа");assert p.locator("#hudVitalDetails").is_visible();click(p,"Состояние персонажа")
 stats_containment(p);shot(p,"compact-field-desktop")
 click(p,"Рюкзак");p.wait_for_selector(".inventory-dialog");assert p.locator(".inventory-dialog #actions").bounding_box()["y"]<310;carried=p.locator(".bag-item").count();assert carried>0;click(p,"Все виды");assert p.locator(".bag-item").count()>=carried;click(p,"В наличии");assert p.locator(".bag-item").count()==carried;shot(p,"compact-inventory-desktop");p.keyboard.press("Escape");p.wait_for_selector("#hud")
 click(p,"Журнал");p.wait_for_selector(".journal-dialog");shot(p,"compact-journal-desktop");click(p,"Закрыть окно");p.wait_for_selector("#hud")
 assert not errors,errors;p.close()
 p,errors=page(390,844,True);p.wait_for_selector(".touch-stick");shot(p,"compact-city-mobile");bounds(p)
 load(p,s);p.wait_for_selector(".touch-stick");shot(p,"compact-field-mobile");bounds(p)
 click(p,"Дополнительные действия");p.locator(".touch-extra").get_by_role("button",name="Рюкзак",exact=True).click();p.wait_for_selector(".inventory-dialog");assert p.locator(".inventory-dialog").evaluate("e=>e.scrollWidth<=e.clientWidth+2");shot(p,"compact-inventory-mobile");click(p,"Закрыть окно");p.wait_for_selector(".touch-stick")
 p.set_viewport_size({"width":320,"height":700});p.wait_for_timeout(500);bounds(p)
 p.set_viewport_size({"width":844,"height":390});p.wait_for_timeout(500);bounds(p);shot(p,"compact-landscape-mobile")
 assert not errors,errors;b.close()
 print("PASS native compact HUD, desktop shortcuts, minimap, contextual conditions, inventory filters, modal back, mobile portrait/landscape")
