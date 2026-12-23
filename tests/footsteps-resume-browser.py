"""Actual built Next/WebGL gameplay and WebAudio gesture recovery regression.
Run `npm run build:next -- --base /next/` before this test. Real game inputs
and native WebAudio buffer starts; simulated context suspension reproduces
browser interruption without claiming a particular physical device does it.
"""
import json,mimetypes,os,shutil
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
root=Path(os.environ.get('DAWN_DIST',Path(__file__).resolve().parents[1]/'dist-next'))
fixture={'version':2,'layout':4,'seed':'dawn','player':{'x':728,'z':417,'angle':0,'hp':100,'step':0,'stamina':100,'meds':2,'car':-1,'invincible':60}, 'cars':[],'choices':[],'ending':'','weapons':[[12,None],[30,150],[6,42],[5,35],[1,24],[1,16]],'currentWeapon':0,'elapsed':9,'dayTime':6.9,'kills':0,'wave':0,'waveTime':0,'weatherIndex':0,'weatherTime':999,'generated':[],'destroyed':[],'collected':[],'people':[],'zombies':[],'drops':[],'supplies':{'water':4,'food':4,'wood':10,'parts':3,'bandages':2,'fuel':1,'molotov':2},'groundWetness':0,'spawnTime':100,'fires':[]}
with sync_playwright() as a:
 b=a.chromium.launch(executable_path=os.environ.get('DAWN_CHROMIUM',shutil.which('chromium')),args=['--enable-unsafe-swiftshader','--no-sandbox']);p=b.new_page(offline=True,viewport={'width':640,'height':480});p.set_default_timeout(120000)
 errors=[];p.on('pageerror',lambda e:(errors.append(str(e)),print('PAGEERROR',str(e),flush=True)))
 p.on('console',lambda m:print(m.type,m.text[:400],flush=True) if m.type in ('warning','error') or 'Babylon.js' in m.text or 'FOOT' in m.text else None)
 def serve(r):
  path=urlparse(r.request.url).path.removeprefix('/next/').lstrip('/') or 'index.html';f=root/path
  if not f.is_file():return r.fulfill(status=404,body='not found: '+path)
  r.fulfill(path=f,content_type=mimetypes.guess_type(str(f))[0] or 'application/octet-stream')
 p.route('http://localhost/**',serve)
 p.add_init_script('localStorage.setItem("ds.shadows","false");localStorage.setItem("ds.quality","low");localStorage.setItem("ds.grain","false");localStorage.setItem("ds.walkDirection","world");localStorage.setItem("ds.mute","false"); if(!localStorage.getItem("ds.save.2")){const fixture='+json.dumps(fixture)+';fixture.savedRevision=Date.now();localStorage.setItem("ds.save.2",JSON.stringify(fixture));}')
 p.add_init_script('''window.footProof={plays:[],states:[],resumes:0};const Base=window.AudioContext;window.AudioContext=class extends Base{constructor(...a){super(...a);window.ctx=this;footProof.states.push(this.state);this.addEventListener('statechange',()=>footProof.states.push(this.state));}resume(){footProof.resumes++;return super.resume();}createBufferSource(){let s=super.createBufferSource(),start=s.start;const ctx=this;s.start=function(...args){if(!this.loop&&this.buffer?.sampleRate===32000){let d=this.buffer.getChannelData(0),peak=0,energy=0;for(let i=0;i<d.length;i++){peak=Math.max(peak,Math.abs(d[i]));energy+=d[i]*d[i];}footProof.plays.push({length:d.length,peak,rms:Math.sqrt(energy/d.length),rate:this.playbackRate.value,state:ctx.state,t:ctx.currentTime});console.log('FOOT_PLAY',JSON.stringify(footProof.plays.at(-1)));}return start.apply(this,args);};return s;}}''')
 p.goto('http://localhost/next/?renderer=webgl',wait_until='domcontentloaded');p.get_by_text('ПРОДОЛЖИТЬ',exact=True).click();p.wait_for_selector('#hud');print('HUD',p.evaluate('footProof'),flush=True)
 p.wait_for_function("document.querySelector('#game').dataset.rendererStatus==='webgl'",polling=500,timeout=140000); print('WEBGL',p.locator('#worldInfo').inner_text(),p.evaluate('footProof'),flush=True)
 def walk(count):
  baseline=p.evaluate('footProof.plays.length');p.keyboard.down('d')
  try:
   p.wait_for_function('n=>footProof.plays.length>=n',arg=baseline+count,polling=300,timeout=120000)
  except Exception as e:
   print('WALK_TIMEOUT',p.locator('#worldInfo').inner_text(),p.evaluate('footProof'),p.locator('#game').evaluate('(g)=>({...g.dataset})'),flush=True);raise
  finally:p.keyboard.up('d')
  print('WALK',p.locator('#worldInfo').inner_text(),p.evaluate('footProof'),flush=True)
 walk(2)
 assert all(q['state']=='running' and .015<q['rms']<.4 and .15<q['peak']<.85 for q in p.evaluate('footProof.plays'))
 p.keyboard.press('Escape');p.get_by_text('ПРОДОЛЖИТЬ',exact=True).wait_for();print('PAUSE',p.evaluate('footProof'),flush=True)
 p.evaluate('ctx.suspend()');print('SUSPENDED',p.evaluate('ctx.state'),flush=True)
 assert p.evaluate('ctx.state')=='suspended'
 p.keyboard.press('Escape')
 p.wait_for_function("ctx.state==='running'",polling=300,timeout=30000)
 print('RESUME',p.evaluate('footProof'),p.evaluate('ctx.state'),flush=True)
 walk(1)
 # A direct gameplay key must also recover an interrupted context without opening the menu.
 p.evaluate('ctx.suspend()');assert p.evaluate('ctx.state')=='suspended'
 p.keyboard.press('a');p.wait_for_function("ctx.state==='running'",polling=300,timeout=30000)
 walk(1)
 assert p.evaluate('footProof.resumes')>=2
 print('PASS native WebGL footstep playback and context recovery in real gameplay',p.evaluate('footProof'),flush=True)
 assert not errors,errors
 b.close()
