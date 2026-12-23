"""Gameplay (not a synthetic geometry gallery): equip different cosmetic
item models and locate a streamed infrastructure tower in the same world.
Start Vite Next on port 5208 before running this test."""
from copy import deepcopy
from pathlib import Path
import os,shutil,json
from playwright.sync_api import sync_playwright
from PIL import Image,ImageStat
from episode_fixture import raw_save
out=Path(os.environ.get("DAWN_MODEL_SHOTS","/tmp/dawn8-models-shots"));out.mkdir(parents=True,exist_ok=True)
bundle=os.getenv("DAWN_TEST_BUILD")
url="http://localhost/" if bundle else os.getenv("DAWN_MODEL_URL","http://127.0.0.1:5208/?renderer=webgl")
with sync_playwright() as api:
 b=api.chromium.launch(executable_path=os.environ.get("DAWN_CHROMIUM",shutil.which("chromium")),args=["--no-sandbox","--enable-unsafe-swiftshader"])
 p=b.new_page(offline=bool(bundle),viewport={"width":960,"height":660})
 if bundle:p.route("http://localhost/",lambda r:r.fulfill(path=bundle,content_type="text/html"))
 p.set_default_timeout(100000)
 errors=[];p.on("pageerror",lambda e:(errors.append(str(e)),print("PAGE",e,flush=True)))
 p.on("console",lambda m:errors.append(m.text[:2500]) if "Unable to compile effect" in m.text or "SHADER ERROR" in m.text else None)
 p.add_init_script('''localStorage.setItem("ds.shadows","false");localStorage.setItem("ds.quality","medium");localStorage.setItem("ds.grain","false");
 if(sessionStorage.fixture){const s=JSON.parse(sessionStorage.fixture);s.savedRevision=Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1;localStorage.setItem("ds.save.2",JSON.stringify(s));sessionStorage.removeItem("fixture");}
 ''')
 p.goto(url);print("loaded menu",flush=True);p.fill(".seed input","dawn");p.click("#start")
 template=raw_save(p);print("saved starting world",flush=True)
 def load(s):
  p.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)",s);p.reload();p.click("#start");print("loaded fixture",s["player"]["x"],s["player"]["z"],flush=True)
  p.wait_for_function("document.querySelector('#game')?.dataset.rendererStatus==='webgl'")
  p.wait_for_timeout(500);print("rendering",p.locator("#game").get_attribute("data-shader-warmup"),flush=True)
  assert p.locator("#game").get_attribute("data-renderer")=="webgl"
 def fixture(x,z):
  s=deepcopy(template);s.pop("episode",None)
  s["player"].update(x=x,z=z,hp=100,car=-1,invincible=100)
  s.update(elapsed=9,dayTime=14.1,weatherTime=999,weatherIndex=0,front=0,groundWetness=0,floor=1,lift=0,people=[],zombies=[],fires=[])
  return s
 load(fixture(-868,-1009))
 p.locator("#game").dispatch_event("wheel",{"deltaY":-1800})
 p.mouse.move(720,320);p.wait_for_timeout(600)
 for index,name,hud in [(1,"short-item","ПИСТОЛЕТ"),(3,"heavy-item","ДРОБОВИК"),(5,"arc-item","ЛУК"),(6,"wide-item","АРБАЛЕТ")]:
  p.keyboard.press(str(index));p.wait_for_timeout(400)
  p.wait_for_function("hud=>document.querySelector('#weapon')?.textContent===hud",arg=hud)
  shot=out/(name+".png");p.screenshot(path=shot)
  assert max(ImageStat.Stat(Image.open(shot).convert("RGB").crop((280,160,650,500))).stddev)>10
  print("PASS actual held item",name,flush=True)
 if bundle:
  pos=json.loads(os.environ["DAWN_TOWER_FIXTURE"])
  load(fixture(pos["x"],pos["z"]))
 else:
  pos=p.evaluate("""async()=>{const r=await import('/src/engine/region.ts');
  const list=r.sites.filter(s=>s.infrastructure==='radio'||s.infrastructure==='cell');
  const q=list.find(s=>r.shore(s.x+s.radius+4,s.z-1)>2)||list[0];
  return q&&{x:q.x+q.radius+4,z:q.z+.8,towerX:q.x+q.radius+2.25,towerZ:q.z-2.5,height:q.infrastructure==='radio'?17.35:14};}""")
  assert pos,pos
  load(fixture(pos["x"],pos["z"]))
  p.wait_for_function("""async pos=>{const {chunks}=await import('/src/engine/world.ts');return [...chunks.values()].some(c=>c.visualReady&&c.objects.some(o=>['infraRadio','infraCell'].includes(o.type)&&Math.hypot(o.x-pos.towerX,o.z-pos.towerZ)<.02))}""",arg=pos)
 p.screenshot(path=out/"world-tower.png")
 assert not errors,errors
 print("PASS actual streamed tower",pos,flush=True)
 b.close()
