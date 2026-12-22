"""Offline WebGL gameplay: material differentiation and high-terrain clip regression."""
from copy import deepcopy
from pathlib import Path
import os,shutil
from PIL import Image,ImageStat
from io import BytesIO
from playwright.sync_api import sync_playwright
from episode_fixture import raw_save
bundle=Path(os.environ.get("DAWN_TEST_BUILD",Path(__file__).resolve().parents[1]/"dist/index.html"))
out=Path(os.environ["DAWN_MATERIAL_SHOTS"]) if os.environ.get("DAWN_MATERIAL_SHOTS") else None
with sync_playwright() as api:
 b=api.chromium.launch(executable_path=shutil.which("chromium"),args=["--enable-unsafe-swiftshader"])
 p=b.new_page(offline=True,viewport={"width":1360,"height":920})
 p.set_default_timeout(60000)
 errors=[];p.on("pageerror",lambda e: errors.append(str(e)))
 p.on("console",lambda e: errors.append(e.text) if e.type=="error" else None)
 p.route("http://localhost/",lambda r:r.fulfill(path=bundle,content_type="text/html"))
 p.add_init_script("""if(sessionStorage.fixture){localStorage.setItem("ds.save.2",JSON.stringify({...JSON.parse(sessionStorage.fixture),savedRevision:Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1}));sessionStorage.removeItem('fixture');} localStorage.setItem('ds.shadows',sessionStorage.shadows||'true');""")
 p.goto("http://localhost/");p.fill(".seed input","dawn");p.click("#start")
 base=raw_save(p);m=base["episodeWaypoints"][4]
 print("camp",m,flush=True)
 for name,x,z,step,shadow in [("cliff",m["x"]-59,m["z"]-33,5,True),("cliff-no-shadow",m["x"]-59,m["z"]-33,5,False),("ridge",m["x"]-107,m["z"]-55,5,True),("city",-66.5,-70.85,0,True),("ruin",-66.5,-70.85,5,True)]:
  s=deepcopy(base);s["episode"]["step"]=step;s["player"].update(x=x,z=z,hp=100,car=-1)
  s.update(cars=[],people=[],zombies=[],dayTime=13.2,weatherIndex=0,front=0,weatherTime=999)
  p.evaluate("([s,sh])=>{sessionStorage.fixture=JSON.stringify(s);sessionStorage.shadows=String(sh)}",[s,shadow]);p.reload();p.get_by_text("ПРОДОЛЖИТЬ",exact=True).click();p.wait_for_selector("#worldInfo");p.wait_for_timeout(800)
  assert p.locator("#game").get_attribute("data-renderer")=="webgl"
  shot=p.screenshot()
  if out: (out/(name+".png")).write_bytes(shot)
  px=Image.open(BytesIO(shot)).convert("RGB")
  assert max(ImageStat.Stat(px.crop((220,185,900,685))).stddev)>9
  if name=="ridge":
   # A steep rock face used to be replaced by a large flat cyan hole.
   # The sampled central area of the same rock must now be opaque.
   hole=px.crop((15,300,160,490))
   cyan=sum(1 for r,g,b in hole.getdata() if b>165 and b-r>40 and g-r>28)
   assert cyan/hole.width/hole.height<.06,cyan
  print("PASS",name,p.locator("#worldInfo").inner_text().splitlines()[-1],flush=True)
 assert not errors,errors
 b.close()
