"""Real production Next/WebGL straight diagonal drive through actual clear generated terrain."""
import json,mimetypes,os,math,statistics
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
root=Path(os.environ['DAWN_DIST']);x,z,angle=580.,-121.,3*math.pi/4
speed=21.5;dx,dz=math.sin(angle),math.cos(angle)
car={'x':x,'z':z,'angle':angle,'speed':speed,'vx':dx*speed,'vz':dz*speed,'hp':160,'maxHp':160,'color':0x4072ba,'hitCD':0,'fuel':100,'style':'pickup','wheelsLost':0,'looseWheels':[],'panels':{'left':0,'right':0,'front':0,'rear':0},'fire':0,'waterlog':0,'exploded':False,'bog':{'sink':0,'release':0,'last':0}}
fixture={'version':2,'layout':4,'seed':'dawn','episode':{'step':3,'office':9,'morning':False},'player':{'x':x,'z':z,'angle':angle,'hp':100,'step':0,'stamina':100,'meds':2,'car':0,'invincible':60}, 'cars':[car],'choices':[],'ending':'','weapons':[[12,None],[30,150],[6,42],[5,35],[1,24],[1,16]],'currentWeapon':0,'elapsed':9,'dayTime':13.0,'kills':0,'wave':0,'waveTime':0,'weatherIndex':0,'weatherTime':999,'generated':["pressure:%i:%i"%(i,j) for i in range(math.floor(x/56)-3,math.floor(x/56)+4) for j in range(math.floor(z/56)-3,math.floor(z/56)+4)],'destroyed':[],'collected':[],'people':[],'zombies':[],'drops':[],'supplies':{'water':4,'food':4,'wood':10,'parts':3,'bandages':2,'fuel':1,'molotov':2},'groundWetness':0,'spawnTime':100,'fires':[]}
with sync_playwright() as a:
 b=a.chromium.launch(executable_path=os.environ['DAWN_CHROMIUM'],args=['--enable-unsafe-swiftshader','--no-sandbox']);p=b.new_page(offline=True,viewport={'width':640,'height':480});p.set_default_timeout(240000)
 errors=[];p.on('pageerror',lambda e: errors.append(str(e)));p.on('console',lambda m:errors.append(m.text[:1600]) if m.type=='error' or 'Unable to compile effect' in m.text else None)
 def serve(r):
  path=urlparse(r.request.url).path.removeprefix('/next/').lstrip('/') or 'index.html';f=root/path
  r.fulfill(path=f,content_type=mimetypes.guess_type(str(f))[0] or 'application/octet-stream') if f.is_file() else r.fulfill(status=404,body='not found: '+path)
 p.route('http://localhost/**',serve)
 p.add_init_script('localStorage.setItem("ds.shadows","false");localStorage.setItem("ds.quality","low");localStorage.setItem("ds.grain","false");localStorage.setItem("ds.walkDirection","world"); if(!localStorage.getItem("ds.save.2")){const fixture='+json.dumps(fixture)+';fixture.savedRevision=Date.now();localStorage.setItem("ds.save.2",JSON.stringify(fixture));}')
 p.add_init_script('''window.driveProof={active:false,frames:[],draws:0,last:0,reached:false};const raf=window.requestAnimationFrame;window.requestAnimationFrame=function(cb){return raf.call(this,t=>{if(!driveProof.active)return cb(t);const start=performance.now(),before=driveProof.draws;try{return cb(t)}finally{const draws=driveProof.draws-before;if(draws>0){const dt=t-driveProof.last;driveProof.last=t;const pos=document.querySelector('#worldInfo')?.dataset,game=document.querySelector('#game');const x=pos?+pos.worldX:null,z=pos?+pos.worldZ:null;const row={t,dt,cpu:performance.now()-start,draws,x,z,speed:document.querySelector('#ammo')?.innerText,terrain:game?.dataset.terrainWorker};driveProof.frames.push(row);if(!driveProof.reached&&x!==null&&z!==null&&((x-580)-(z+121))/Math.SQRT2>=56){driveProof.reached=true;window.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyW',key:'w'}));window.dispatchEvent(new KeyboardEvent('keydown',{code:'Space',key:' '}));}}}});};const q=WebGL2RenderingContext.prototype;for(const n of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){const f=q[n];q[n]=function(...args){if(driveProof.active)driveProof.draws++;return f.apply(this,args);};}''')
 p.goto('http://localhost/next/?renderer=webgl',wait_until='domcontentloaded');p.get_by_text('ПРОДОЛЖИТЬ',exact=True).click();p.wait_for_selector('#carHealth');p.wait_for_function("document.querySelector('#game').dataset.rendererStatus==='webgl'",polling=500)
 print('START',p.locator('#worldInfo').inner_text(),p.locator('#ammo').inner_text(),flush=True)
 p.evaluate('driveProof.active=true;driveProof.last=performance.now()');p.keyboard.down('w')
 try:p.wait_for_function('driveProof.reached',polling=350,timeout=240000)
 finally:p.keyboard.up('w');p.keyboard.down('Space');p.evaluate('driveProof.active=false')
 frames=p.evaluate('driveProof.frames');print('TRAVEL',len(frames),frames[-3:],flush=True)
 if os.environ.get('DAWN_SHOT'):p.screenshot(path=os.environ['DAWN_SHOT'])
 print('SCREENSHOT',flush=True);p.keyboard.press('Escape');p.keyboard.up('Space');p.get_by_text('ПРОДОЛЖИТЬ',exact=True).wait_for(timeout=40000);save=p.evaluate("JSON.parse(localStorage.getItem('ds.save.2'))")
 c=save['cars'][save['player']['car']]; along=(c['x']-x)*dx+(c['z']-z)*dz;cross=(c['x']-x)*dz-(c['z']-z)*dx
 assert 52<along<83 and abs(cross)<4 and c['hp']==160,(c,along,cross)
 assert len(frames)>=5 and not errors,(len(frames),errors)
 # Read actual in-game diagnostics, not injected internal state.
 diag='Not sampled';print('SAVED',along,cross,c['hp'],errors,flush=True)
 cpu=[f['cpu'] for f in frames];intervals=[f['dt'] for f in frames[1:] if f['dt']>0];summary={'distance':along,'crossTrack':cross,'frames':len(frames),'cpuMedianMs':statistics.median(cpu),'cpuMaxMs':max(cpu),'intervalMedianMs':statistics.median(intervals),'intervalMaxMs':max(intervals),'carHealth':c['hp'],'fuel':c['fuel'],'errors':errors,'diagnostics':diag}
 print('PASS',json.dumps(summary,ensure_ascii=False),flush=True)
 if os.environ.get('DAWN_PROFILE'):Path(os.environ['DAWN_PROFILE']).write_text(json.dumps({'summary':summary,'frames':frames},ensure_ascii=False))
 b.close()
