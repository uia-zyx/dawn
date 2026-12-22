"""Actual offline production gameplay: authored milestone, independent autosave and rollback."""
import os,shutil,math,json
from copy import deepcopy
from pathlib import Path
from playwright.sync_api import sync_playwright
from episode_fixture import raw_save
bundle=Path(os.environ.get("DAWN_TEST_BUILD",Path(__file__).resolve().parents[1]/"dist/index.html"))
with sync_playwright() as api:
 b=api.chromium.launch(executable_path=shutil.which("chromium"),args=["--enable-unsafe-swiftshader"])
 p=b.new_page(offline=True,viewport={"width":1000,"height":700})
 p.add_init_script('localStorage.setItem("ds.walkDirection","world");')
 p.set_default_timeout(65000)
 errors=[]
 p.on("pageerror",lambda e: errors.append(str(e)))
 p.route("http://localhost/",lambda r:r.fulfill(path=bundle,content_type="text/html"))
 p.add_init_script("""localStorage.setItem("ds.shadows","false");localStorage.setItem("ds.quality","low");
 if(sessionStorage.fixture){const s=JSON.parse(sessionStorage.fixture);s.savedRevision=Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1;localStorage.setItem("ds.save.2",JSON.stringify(s));sessionStorage.removeItem("fixture");}
 """)
 def cp():
  return p.evaluate("JSON.parse(localStorage.getItem('ds.checkpoint.1'))")
 def click(name):
  p.get_by_role("button",name=name,exact=True).click()
 p.goto("http://localhost/");p.fill(".seed input","dawn");p.click("#start")
 start=raw_save(p); c=cp()
 assert c["key"]=="start" and c["seed"]=="dawn"
 p.keyboard.down("s")
 try:p.wait_for_function("document.querySelector('#tip')?.innerText.includes('ДВЕРЬ')")
 finally:p.keyboard.up("s")
 p.keyboard.press("e")
 p.keyboard.down("s")
 try:p.wait_for_function(r"z=>Number(document.querySelector('#worldInfo')?.innerText.match(/Z (-?\d+)/)?.[1])>=z",arg=math.ceil(start["player"]["z"]+3.1))
 finally:p.keyboard.up("s")
 p.keyboard.press("Escape")
 latest=raw_save(p)
 assert latest["savedRevision"]>c["rev"] and cp()==c
 p.keyboard.press("Escape")
 p.keyboard.press("q");click("Передать заявку №12")
 milestone=cp()
 assert milestone["key"]=="morning" and milestone["rev"]>c["rev"]
 click("Продолжить пешком")
 p.keyboard.down("s")
 p.wait_for_timeout(1750)
 p.keyboard.up("s")
 p.keyboard.press("Escape")
 ordinary=raw_save(p)
 assert ordinary["savedRevision"]>milestone["rev"] and cp()==milestone
 p.click("#checkpoint");click("Назад")
 assert raw_save(p)==ordinary and cp()==milestone
 p.click("#checkpoint")
 with p.expect_navigation():click("Восстановить")
 p.wait_for_selector("#hud")
 p.wait_for_function("!document.querySelector('#menu') && !sessionStorage.getItem('ds.resumeCheckpoint')")
 restored=raw_save(p)
 expected=json.loads(milestone["core"])
 assert restored["episode"]==expected["episode"] and restored["player"]["x"]==expected["player"]["x"]
 assert restored["player"]["z"]==expected["player"]["z"] and restored["savedRevision"]>ordinary["savedRevision"]
 assert cp()==milestone and not errors,errors
 print("PASS actual opening and morning quest checkpoint, normal save independent, cancel preserves it, restore auto resumes exact position",flush=True)
 # Enter a post-apocalyptic legacy-style save at the first story milestone,
 # then create a newer ordinary save within that same milestone and die.
 def load(s):
  p.evaluate("s=>{sessionStorage.removeItem('ds.resumeCheckpoint');sessionStorage.removeItem('ds.resumeSave');sessionStorage.fixture=JSON.stringify(s)}",s)
  p.reload();p.wait_for_function("document.querySelector('#start')?.innerText.includes('ПРОДОЛЖИТЬ')");p.click("#start");p.wait_for_selector("#hud")
 later=deepcopy(restored);later["episode"]=None
 later["choices"]=[]
 target=later["waypoints"][0]
 later["player"].update(x=target["x"],z=target["z"]+11,hp=80,car=-1)
 later["people"]=[];later["zombies"]=[]
 load(later);p.keyboard.press("Escape")
 safe=raw_save(p);safe_point=cp()
 assert safe_point["key"]=="prologue:0" and safe_point["rev"]>milestone["rev"]
 dying=deepcopy(safe);dying["player"].update(hp=1,invincible=0);dying["elapsed"]=2.96
 dying["vitals"]["bleeding"]=True
 dying["supplies"]["food"]=max(0,safe["supplies"]["food"]-1)
 load(dying)
 p.get_by_role("heading",name="Вы погибли").wait_for()
 assert cp()==safe_point and raw_save(p)["player"]["hp"]==1
 if os.environ.get("DAWN_CHECKPOINT_SHOTS"):
  p.screenshot(path=Path(os.environ["DAWN_CHECKPOINT_SHOTS"])/"death-checkpoint.png")
 with p.expect_navigation():click("Вернуться к контрольной точке")
 p.wait_for_function("!document.querySelector('#menu') && !!document.querySelector('#hud')")
 result=raw_save(p)
 expected=json.loads(safe_point["core"])
 assert result["player"]["hp"]==expected["player"]["hp"]==80
 assert result["supplies"]==expected["supplies"] and result["choices"]==expected["choices"]
 # The checkpoint remains available after actual reload and independent
 # IndexedDB persistence, rather than being consumed or overwritten.
 assert cp()==safe_point
 durable=p.evaluate("""()=>new Promise((resolve,reject)=>{const r=indexedDB.open('keyval-store');r.onerror=()=>reject(r.error);r.onsuccess=()=>{const q=r.result.transaction('keyval').objectStore('keyval').get('ds.checkpoint.1');q.onerror=()=>reject(q.error);q.onsuccess=()=>resolve(q.result);}})""")
 assert durable["key"]==safe_point["key"] and durable["rev"]==safe_point["rev"]
 assert not errors,errors
 print("PASS actual death shows checkpoint choice, ordinary save retained before action; restored health/supplies/choices from separate durable snapshot",flush=True)
 b.close()
