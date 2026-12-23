"""Browser proof: a genuine game start and audible dawn PCM phrases; night song is absent.
Run against the Next production build (DAWN_VISUAL_DIST override)."""
import os,shutil,mimetypes
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
from episode_fixture import raw_save
from copy import deepcopy
root=Path(os.environ.get("DAWN_VISUAL_DIST",Path(__file__).resolve().parents[1]/"dist-next"))
with sync_playwright() as a:
 b=a.chromium.launch(executable_path=os.environ.get("DAWN_CHROMIUM",shutil.which("chromium")),args=["--enable-unsafe-swiftshader","--no-sandbox"])
 p=b.new_page(offline=True,viewport={"width":900,"height":680});p.set_default_timeout(120000)
 errors=[];p.on("pageerror",lambda e:errors.append(str(e)))
 def serve(r):
  path=urlparse(r.request.url).path.lstrip("/") or "index.html";f=root/path
  if not f.is_file():return r.fulfill(status=404,body="not found: "+path)
  r.fulfill(path=f,content_type=mimetypes.guess_type(str(f))[0] or "application/octet-stream")
 p.route("http://localhost/**",serve)
 p.add_init_script('''localStorage.setItem("ds.shadows","false");localStorage.setItem("ds.quality","low");localStorage.setItem("ds.mute","false");
 if(sessionStorage.fixture){const s=JSON.parse(sessionStorage.fixture);s.savedRevision=Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1;localStorage.setItem("ds.save.2",JSON.stringify(s));sessionStorage.removeItem("fixture");}
 window.birdProof={plays:0,peak:0,energy:0,looping:0,voiceConnects:0};
 const Base=window.AudioContext;window.AudioContext=class extends Base{
 constructor(...args){super(...args);window.ctx=this;}
 createBufferSource(){let s=super.createBufferSource(),start=s.start,connect=s.connect;s.connect=function(...args){if(this.buffer?.sampleRate===24000&&this.buffer.duration<1.1)birdProof.voiceConnects++;return connect.apply(this,args);};
 s.start=function(...args){if(this.buffer?.sampleRate===24000&&this.buffer.duration<1.1){let data=this.buffer.getChannelData(0),e=0,peak=0;for(let i=0;i<data.length;i++){e+=data[i]*data[i];peak=Math.max(peak,Math.abs(data[i]));}birdProof.plays++;birdProof.energy=Math.sqrt(e/data.length);birdProof.peak=peak;birdProof.looping+=+this.loop;}return start.apply(this,args);};return s;}
 };''')
 p.goto("http://localhost/?renderer=webgl");p.fill(".seed input","dawn");p.click("#start");p.wait_for_selector("#hud");base=raw_save(p)
 def load(hour):
  s=deepcopy(base);s.pop("episode",None)
  s["player"].update(x=-870,z=-1084,hp=100,car=-1,invincible=100)
  s.update(elapsed=9,dayTime=hour,weatherTime=999,weatherIndex=0,front=0,groundWetness=0,floor=1,lift=0,people=[],zombies=[],fires=[])
  p.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)",s);p.reload();p.click("#start");p.wait_for_selector("#hud");p.wait_for_function("window.ctx?.state==='running'")
 load(6.6)
 p.wait_for_function("birdProof.plays>=1",timeout=55000)
 proof=p.evaluate("birdProof");print("DAWN",proof,flush=True)
 assert proof["voiceConnects"]>=1 and .04<proof["energy"]<.4 and .1<proof["peak"]<.95 and proof["looping"]==0
 load(0)
 p.wait_for_timeout(6500)
 proof=p.evaluate("birdProof");print("NIGHT",proof,flush=True)
 assert proof["plays"]==0
 assert not errors,errors
 b.close()
