"""Default cursor-relative movement in the real production HTML."""
import math,os,shutil
from pathlib import Path
from playwright.sync_api import sync_playwright
from episode_fixture import raw_save
bundle=Path(os.environ.get("DAWN_TEST_BUILD",Path(__file__).resolve().parents[1]/"dist/index.html"))
with sync_playwright() as api:
 b=api.chromium.launch(executable_path=shutil.which("chromium"),args=["--enable-unsafe-swiftshader"])
 p=b.new_page(offline=True,viewport={"width":1000,"height":700})
 p.set_default_timeout(50000)
 errors=[]
 p.on("pageerror",lambda e: errors.append(str(e)))
 p.route("http://localhost/",lambda r:r.fulfill(path=bundle,content_type="text/html"))
 p.add_init_script("""localStorage.setItem("ds.shadows","false");localStorage.setItem("ds.quality","low");
 if(sessionStorage.fixture){const s=JSON.parse(sessionStorage.fixture);s.savedRevision=Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1;localStorage.setItem("ds.save.2",JSON.stringify(s));sessionStorage.removeItem("fixture");}
 """)
 p.goto("http://localhost/");p.fill(".seed input","dawn");p.click("#start")
 initial=raw_save(p)
 initial["episode"]["step"]=1
 initial["player"].update(initial["episodeWaypoints"][1],car=-1)
 p.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)",initial)
 p.reload();p.click("#start");p.wait_for_selector("#hud")
 p.keyboard.press("Escape");parked=raw_save(p)
 car=next(c for c in parked["cars"] if c.get("episodeRole")=="dacha")
 # Start partway along the clear street in front of the parked story car,
 # facing along the lane. This avoids spawning within the vehicle footprint.
 parked["player"].update(x=car["x"]+math.sin(car["angle"])*8,z=car["z"]+math.cos(car["angle"])*8,car=-1)
 p.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)",parked)
 p.reload();p.click("#start");p.wait_for_selector("#hud")
 p.keyboard.press("Escape");reference=raw_save(p);p.keyboard.press("Escape")
 # Choose a side of the screen corresponding to the road's forward axis.
 sx=math.sin(car["angle"]);sz=math.cos(car["angle"])
 x=500+sx*250;y=350+sz*220
 p.mouse.move(x,y);p.keyboard.down("w")
 try:
  p.wait_for_function(r"""p=>{const a=document.querySelector('#worldInfo')?.innerText.match(/X (-?\d+)\s+Z (-?\d+)/);return a&&Math.hypot(+a[1]-p.x,+a[2]-p.z)>2;}""",arg=reference["player"],timeout=35000)
 finally:p.keyboard.up("w")
 p.keyboard.press("Escape")
 moved=raw_save(p)["player"]
 dx=moved["x"]-reference["player"]["x"];dz=moved["z"]-reference["player"]["z"]
 assert dx*sx+dz*sz>1.3,(dx,dz,sx,sz)
 assert math.sin(moved["angle"])*sx+math.cos(moved["angle"])*sz>.85,moved
 p.keyboard.press("Escape")
 # Reticle stays on the same side; S must now walk back without facing away.
 p.mouse.move(x,y);p.keyboard.down("s")
 try:
  p.wait_for_function(r"""p=>{const a=document.querySelector('#worldInfo')?.innerText.match(/X (-?\d+)\s+Z (-?\d+)/);return a&&Math.hypot(+a[1]-p.x,+a[2]-p.z)>1.5;}""",arg=moved,timeout=35000)
 finally:p.keyboard.up("s")
 p.keyboard.press("Escape");back=raw_save(p)["player"]
 assert (back["x"]-moved["x"])*sx+(back["z"]-moved["z"])*sz<-.9,(back,moved)
 assert math.sin(back["angle"])*sx+math.cos(back["angle"])*sz>.85,back
 # The new hybrid setting keeps A/D fixed on the screen even when the
 # hero faces down, where fully cursor-relative strafe used to reverse them.
 p.keyboard.press("Escape");p.mouse.move(500,620)
 p.keyboard.down("d")
 try:
  p.wait_for_function(r"""x=>{const a=document.querySelector('#worldInfo')?.innerText.match(/X (-?\d+)/);return a&&+a[1]>x+1.1;}""",arg=back["x"],timeout=35000)
 finally:p.keyboard.up("d")
 p.keyboard.press("Escape");right=raw_save(p)["player"]
 assert right["x"]>back["x"]+1.0,(back,right)
 p.keyboard.press("Escape");p.mouse.move(500,620)
 p.keyboard.down("a")
 try:
  p.wait_for_function(r"""x=>{const a=document.querySelector('#worldInfo')?.innerText.match(/X (-?\d+)/);return a&&+a[1]<x-1.1;}""",arg=right["x"],timeout=35000)
 finally:p.keyboard.up("a")
 p.keyboard.press("Escape");left=raw_save(p)["player"]
 assert left["x"]<right["x"]-1.0,(right,left)
 assert not errors,errors
 print("PASS W/S follow cursor, A/D consistently go left/right in real default hybrid gameplay",flush=True)
 b.close()
