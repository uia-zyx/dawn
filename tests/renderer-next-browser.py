"""Hosted Dawn Next: software WebGPU adapter falls back, real play and worker streaming.
Requires npm run build:next and Playwright Chromium. No remote assets are used."""
from pathlib import Path
from urllib.parse import urlparse
import os, mimetypes, shutil
from playwright.sync_api import sync_playwright
from episode_fixture import raw_save
bundle=Path(os.environ.get("DAWN_NEXT_DIST",Path(__file__).resolve().parents[1]/"dist-next"))
with sync_playwright() as a:
 b=a.chromium.launch(executable_path=os.environ.get("DAWN_CHROMIUM",shutil.which("chromium")),args=["--enable-unsafe-webgpu","--enable-unsafe-swiftshader"])
 p=b.new_page(offline=True,viewport={"width":960,"height":540});p.set_default_timeout(90000)
 errors=[];p.on("pageerror",lambda e:errors.append(str(e)))
 def serve(r):
  path=urlparse(r.request.url).path.lstrip('/') or 'index.html';f=bundle/path
  if not f.is_file():return r.fulfill(status=404,body='not found: '+path)
  r.fulfill(path=f,content_type=mimetypes.guess_type(str(f))[0] or 'application/octet-stream')
 p.route('http://localhost/**',serve)
 p.add_init_script('''localStorage.setItem("ds.shadows","false");localStorage.setItem("ds.quality","low");localStorage.setItem("ds.grain","false");
 if(sessionStorage.fixture){const s=JSON.parse(sessionStorage.fixture);s.savedRevision=Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1;localStorage.setItem("ds.save.2",JSON.stringify(s));sessionStorage.removeItem("fixture");}
 window.workerTrace={requests:0,results:0};const NativeWorker=window.Worker;
 window.Worker=class extends NativeWorker{constructor(...a){super(...a);this.addEventListener("message",e=>{if(e.data.samples?.corners?.length===1089)workerTrace.results++});}
 postMessage(data,...rest){if(data.context&&Number.isInteger(data.cx))workerTrace.requests++;return super.postMessage(data,...rest);}}
 ''')
 p.goto('http://localhost/?renderer=webgpu');p.wait_for_selector('#start')
 selected=p.locator('#game').get_attribute('data-backend-selection');print('BACKEND',selected,flush=True)
 p.fill('.seed input','dawn');p.click('#start');p.wait_for_selector('#hud')
 p.wait_for_function("['webgl','webgpu'].includes(document.querySelector('#game')?.dataset.rendererStatus)")
 renderer=p.locator('#game').get_attribute('data-renderer');print('VISIBLE NATIVE',renderer,flush=True)
 assert selected=='webgpu' and renderer=='webgpu' or selected!='webgpu' and renderer=='webgl'
 shots=os.environ.get('DAWN_NEXT_SHOT');
 if shots:p.screenshot(path=shots)
 s=raw_save(p);s['episode']['step']=1;s['player'].update(**s['episodeWaypoints'][1],car=-1)
 p.evaluate("s=>sessionStorage.fixture=JSON.stringify(s)",s);p.reload();p.click('#start')
 p.wait_for_function("['webgl','webgpu'].includes(document.querySelector('#game')?.dataset.rendererStatus)")
 p.keyboard.press('e');p.wait_for_selector('#carHealth')
 p.keyboard.down('w')
 try:p.wait_for_function('JSON.parse(document.querySelector("#game").dataset.terrainWorker||"{}").consumed>0',timeout=65000)
 finally:p.keyboard.up('w')
 p.keyboard.press('Escape');saved=raw_save(p)
 assert saved['player']['car']>=0
 assert p.evaluate('workerTrace.requests')>=1 and p.evaluate('workerTrace.results')>=1
 stats=p.locator('#game').get_attribute('data-terrain-worker');print('WORKER CACHE',stats,flush=True)
 assert not errors,errors
 print('PASS native gameplay, car and terrain worker',p.evaluate('workerTrace'),flush=True)
 b.close()
