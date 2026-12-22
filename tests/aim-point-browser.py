"""Actual gameplay reticle remains visible in disarmed prologue and tracks aim."""
from pathlib import Path
import math,os,shutil
from playwright.sync_api import sync_playwright
from episode_fixture import raw_save
bundle=Path(os.environ.get("DAWN_TEST_BUILD",Path(__file__).resolve().parents[1]/"dist/index.html"))
with sync_playwright() as a:
 b=a.chromium.launch(executable_path=shutil.which("chromium"),args=["--enable-unsafe-swiftshader"])
 p=b.new_page(offline=True,viewport={"width":1000,"height":700})
 p.set_default_timeout(60000)
 errors=[]
 p.on("pageerror",lambda e:errors.append(str(e)))
 p.route("http://localhost/",lambda r:r.fulfill(path=bundle,content_type="text/html"))
 p.add_init_script('localStorage.setItem("ds.shadows","false");localStorage.setItem("ds.quality","low");')
 p.goto("http://localhost/");p.fill(".seed input","dawn");p.click("#start")
 dot=p.locator("#crosshair");dot.wait_for(state="visible")
 assert dot.bounding_box()["width"]<=8
 for x,y in [(740,350),(270,352)]:
   p.mouse.move(x,y);p.wait_for_timeout(550)
   box=dot.bounding_box()
   assert abs(box["x"]+box["width"]/2-x)<1.1 and abs(box["y"]+box["height"]/2-y)<1.1,box
   p.keyboard.press("Escape")
   angle=raw_save(p)["player"].get("angle",0)
   assert math.sin(angle)*(1 if x>500 else -1)>.6,angle
   p.keyboard.press("Escape")
 p.mouse.move(950,620);p.set_viewport_size({"width":750,"height":550})
 p.wait_for_timeout(250)
 box=dot.bounding_box();assert box["x"]<=750 and box["y"]<=550,box
 assert not errors,errors
 print("PASS always-visible disarmed reticle tracks pointer and stored player aim; resize clamped",flush=True)
 b.close()
