"""Actual built Next/WebGL city driving regression and optional profiling.
No FPS guarantee: software WebGL, adaptive internal resolution, shared host.
The saved starting car is on the seed dawn chapter-one western avenue,
short of the crossing; real W input travels across one chunk boundary.
Run `npm run build:next -- --base /next/` first; DAWN_DIST may override build.
"""
import json,mimetypes,os,shutil,statistics
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
root=Path(os.environ.get('DAWN_DIST',Path(__file__).resolve().parents[1]/'dist-next'))
start=-26
target=int(os.environ.get('DAWN_DRIVE_TARGET','-42'))
car={'x':start,'z':25.35,'angle':-1.5707963267948966,'hp':160,'maxHp':160,'color':0x346d80,'speed':0,'vx':0,'vz':0,'hitCD':0,'fuel':100,'style':'sedan','episodeRole':'dacha'}
fixture={'version':2,'layout':4,'seed':'dawn','episode':{'step':1},'player':{'x':car['x'],'z':car['z'],'angle':car['angle'],'hp':100,'step':0,'stamina':100,'meds':2,'car':0,'invincible':60}, 'cars':[car],'choices':[],'ending':'','weapons':[[12,None],[30,150],[6,42],[5,35],[1,24],[1,16]],'currentWeapon':0,'elapsed':9,'dayTime':13.2,'kills':0,'wave':0,'waveTime':0,'weatherIndex':0,'weatherTime':999,'generated':[],'destroyed':[],'collected':[],'people':[],'zombies':[],'drops':[],'supplies':{'water':4,'food':4,'wood':10,'parts':3,'bandages':2,'fuel':1,'molotov':2},'groundWetness':0,'spawnTime':100,'fires':[]}
with sync_playwright() as a:
 b=a.chromium.launch(executable_path=os.environ.get('DAWN_CHROMIUM',shutil.which('chromium')),args=['--enable-unsafe-swiftshader','--no-sandbox']);p=b.new_page(offline=True,viewport={'width':int(os.environ.get('DAWN_DRIVE_WIDTH','800')),'height':int(os.environ.get('DAWN_DRIVE_HEIGHT','560'))});p.set_default_timeout(120000)
 errors=[];p.on('pageerror',lambda e:(errors.append(str(e)),print('PAGEERROR',str(e),flush=True)))
 p.on('console',lambda m:print(m.type,m.text[:200],flush=True) if m.type in ('warning','error') or 'Babylon.js' in m.text else None)
 def serve(r):
  path=urlparse(r.request.url).path.removeprefix('/next/').lstrip('/') or 'index.html';f=root/path
  if not f.is_file():return r.fulfill(status=404,body='not found: '+path)
  r.fulfill(path=f,content_type=mimetypes.guess_type(str(f))[0] or 'application/octet-stream')
 p.route('http://localhost/**',serve)
 p.add_init_script('localStorage.setItem("ds.shadows","false");localStorage.setItem("ds.quality","low");localStorage.setItem("ds.grain","false");localStorage.setItem("ds.walkDirection","world"); if(!localStorage.getItem("ds.save.2")){const fixture='+json.dumps(fixture)+';fixture.savedRevision=Date.now();localStorage.setItem("ds.save.2",JSON.stringify(fixture));}')
 # Measure callbacks actually issuing native WebGL draws, excluding warmup.
 # This includes the game's simulation + JS rendering calls, not GPU time.
 p.add_init_script('''window.driveProof={active:false,frames:[],draws:0,last:0};const raf=window.requestAnimationFrame;window.requestAnimationFrame=function(cb){return raf.call(this,t=>{if(!driveProof.active)return cb(t);const start=performance.now(),before=driveProof.draws;try{return cb(t)}finally{const draws=driveProof.draws-before;if(draws>0){const dt=t-driveProof.last;driveProof.last=t;const pos=document.querySelector('#worldInfo')?.dataset;driveProof.frames.push({t,dt,cpu:performance.now()-start,draws,x:pos?+pos.worldX:null,z:pos?+pos.worldZ:null});}}});};const q=WebGL2RenderingContext.prototype;for(const n of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){const f=q[n];q[n]=function(...args){if(driveProof.active)driveProof.draws++;return f.apply(this,args);};}''')
 p.goto('http://localhost/next/?renderer=webgl',wait_until='domcontentloaded');p.get_by_text('ПРОДОЛЖИТЬ',exact=True).click();p.wait_for_selector('#hud');print('HUD',p.locator('#worldInfo').text_content(),flush=True)
 try:p.wait_for_function("document.querySelector('#game').dataset.rendererStatus==='webgl'",polling=500,timeout=140000)
 except Exception:
  print('NATIVE_TIMEOUT',p.locator('#game').evaluate('(g)=>({...g.dataset})'),flush=True);raise
 p.wait_for_selector('#carHealth');print('WEBGL',p.locator('#worldInfo').text_content(),flush=True)
 p.evaluate('driveProof.active=true;driveProof.last=performance.now()');p.keyboard.down('w')
 try:p.wait_for_function('''target=>{const m=document.querySelector('#worldInfo')?.dataset;return m&&+m.worldX<=target}''',arg=target,polling=350,timeout=140000)
 except Exception:
  print('DRIVE_TIMEOUT',p.locator('#worldInfo').text_content(),p.evaluate('({frames:driveProof.frames.length,last:driveProof.frames.at(-1),status:document.querySelector("#game").dataset.rendererStatus})'),flush=True);raise
 finally:p.keyboard.up('w');p.evaluate('driveProof.active=false')
 frames=p.evaluate('driveProof.frames');print('TRAVEL',p.locator('#worldInfo').text_content(),len(frames),flush=True)
 if os.environ.get('DAWN_DRIVE_SHOT'):p.screenshot(path=os.environ['DAWN_DRIVE_SHOT'])
 p.keyboard.press('Escape');p.get_by_text('ПРОДОЛЖИТЬ',exact=True).wait_for();save=p.evaluate("JSON.parse(localStorage.getItem('ds.save.2'))")
 c=save['cars'][save['player']['car']];assert c['x']<=target+1 and abs(c['z']-25.35)<4 and c['hp']==160,(c,save['player'])
 assert any(f['x'] is not None and f['x']>-32 for f in frames) and any(f['x'] is not None and f['x']<-32 for f in frames),frames
 assert len(frames)>=5 and not errors,(len(frames),errors)
 cpu=[f['cpu'] for f in frames];intervals=[f['dt'] for f in frames[1:] if f['dt']>0];summary={'distance':start-c['x'],'frames':len(frames),'cpuMedianMs':statistics.median(cpu),'cpuMaxMs':max(cpu),'intervalMedianMs':statistics.median(intervals),'intervalMaxMs':max(intervals),'drawCallsMean':statistics.mean(f['draws'] for f in frames),'renderer':p.locator('#game').get_attribute('data-renderer'),'carHealth':c['hp'],'fuel':c['fuel'],'errors':errors}
 print('PASS actual city drive',json.dumps(summary),flush=True)
 if os.environ.get('DAWN_DRIVE_PROFILE'):Path(os.environ['DAWN_DRIVE_PROFILE']).write_text(json.dumps({'summary':summary,'frames':frames}))
 b.close()
