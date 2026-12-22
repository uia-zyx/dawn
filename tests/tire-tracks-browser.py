"""Real production gameplay: asphalt marks, wet-ground tracks, persisted geometry."""
import os,math,shutil
from pathlib import Path
from copy import deepcopy
from playwright.sync_api import sync_playwright
from episode_fixture import raw_save
bundle=Path(os.environ.get("DAWN_TEST_BUILD",Path(__file__).resolve().parents[1]/"dist/index.html"))
shots=Path(os.environ.get("DAWN_TRACK_SHOTS","/tmp/dawn108-track-shots"));shots.mkdir(exist_ok=True)
with sync_playwright() as api:
 b=api.chromium.launch(executable_path=shutil.which("chromium"),args=["--enable-unsafe-swiftshader"])
 p=b.new_page(offline=True,viewport={"width":1200,"height":800});p.set_default_timeout(65000)
 errors=[];p.on("pageerror",lambda e:errors.append(str(e)))
 p.route("http://localhost/",lambda r:r.fulfill(path=bundle,content_type="text/html"))
 p.add_init_script("""localStorage.setItem("ds.shadows","false");localStorage.setItem("ds.quality","medium");
 if(sessionStorage.fixture){const s=JSON.parse(sessionStorage.fixture);s.savedRevision=Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1;localStorage.setItem("ds.save.2",JSON.stringify(s));sessionStorage.removeItem("fixture");}
 """)
 def load(s):
  p.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)",s);p.reload();p.click("#start")
  p.wait_for_function("document.querySelector('#game')?.dataset.rendererStatus==='webgl'")
 def drive(start,meters):
  p.keyboard.down("w")
  try:
   p.wait_for_function(r"""p=>{const a=document.querySelector('#worldInfo')?.innerText.match(/X (-?\d+)\s+Z (-?\d+)/);return a&&Math.hypot(+a[1]-p.x,+a[2]-p.z)>p.m;}""",arg={"x":start["x"],"z":start["z"],"m":meters},timeout=55000)
  finally:p.keyboard.up("w")
  p.keyboard.down("Space")
  p.wait_for_timeout(650);p.keyboard.up("Space");p.keyboard.press("Escape")
  return raw_save(p)
 p.goto("http://localhost/");p.fill(".seed input","dawn");p.click("#start")
 initial=raw_save(p);road=deepcopy(initial);road["episode"]["step"]=1
 road["player"].update(**road["episodeWaypoints"][1],car=-1)
 load(road);p.keyboard.press("e");p.wait_for_selector("#carHealth")
 mounted=raw_save(p);car=mounted["cars"][mounted["player"]["car"]]
 traveled=drive(car,8)
 marks=[r for r in traveled["tireTracks"] if r[3]==1]
 assert len(marks)>30 and max(r[1] for r in marks)>.001 and max(r[2] for r in marks)>.15,(len(marks),marks[:4])
 assert max(r[1] for r in marks)<=.04301
 p.keyboard.press("Escape");p.wait_for_timeout(500);p.screenshot(path=shots/"asphalt.png")
 print("PASS asphalt tracks from actual W",len(marks),"max depth",max(r[1] for r in marks),flush=True)
 # Wet open ground in the established drivetrain regression fixture.
 field=deepcopy(initial);field["episode"]=None;field["people"]=[];field["zombies"]=[]
 field["weatherIndex"]=1;field["weatherTime"]=999;field["groundWetness"]=.93
 field["tireTracks"]=[]
 c=deepcopy(field["cars"][0]);c.pop("episodeRole",None)
 c.update(x=-906.0,z=-973.0,angle=0,speed=3,vx=0,vz=3,hp=160,fuel=100,bog={"sink":0,"last":0,"release":0})
 field["cars"]=[c];field["player"].update(x=c["x"],z=c["z"],car=0,angle=0,hp=100)
 load(field);p.wait_for_selector("#carHealth")
 # A stuck car may crawl rather than reach a fixed distance; persistent tire
 # marks are checked after a measured amount of actual simulation instead.
 for attempt in range(20):
  p.keyboard.down("w")
  p.wait_for_timeout(650)
  p.keyboard.up("w")
  p.keyboard.press("Escape")
  soil=raw_save(p);ground=[r for r in soil["tireTracks"] if r[3]==0]
  if soil["elapsed"]>=field["elapsed"]+1.5 and len(ground)>15 and max(r[1] for r in ground)>.025:break
  p.keyboard.press("Escape")
 else:raise AssertionError(("not enough simulated driving",soil["elapsed"],ground[:5]))
 assert len(ground)>15 and max(r[1] for r in ground)>.025,(len(ground),ground[:4])
 assert max(r[1] for r in ground)>max(r[1] for r in marks)
 load(soil);p.keyboard.press("e");p.wait_for_selector("#carHealth",state="hidden")
 p.wait_for_timeout(900);p.screenshot(path=shots/"wet-ground.png")
 p.keyboard.press("Escape")
 restored=raw_save(p)
 before={r[0]:r[1:] for r in ground};after={r[0]:r[1:] for r in restored["tireTracks"]}
 assert all(k in after and after[k][0]>=v[0]-.00002 for k,v in before.items())
 assert not errors,errors
 print("PASS muddy wheel grooves persist after reload",len(ground),"max depth",max(r[1] for r in ground),flush=True)
 b.close()
