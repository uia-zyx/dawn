"""Native manual Canvas/3D stage skin parity at the actual ward cutscene."""
import json,mimetypes,os,shutil
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
root=Path(os.environ['DAWN_DIST']);quality=os.environ.get('DAWN_QUALITY','high');scene='ward-skin';x,z,hour=-48,25.35,13.2;mode=os.environ.get('DAWN_RENDER','canvas')
fixture={'version':2,'layout':4,'seed':'dawn','episode':{'step':1},'player':{'x':x,'z':z,'angle':0,'hp':100,'step':0,'stamina':100,'meds':2,'car':-1,'invincible':60}, 'cars':[],'choices':[],'ending':'','weapons':[[12,None],[30,150],[6,42],[5,35],[1,24],[1,16]],'currentWeapon':0,'elapsed':9,'dayTime':hour,'kills':0,'wave':0,'waveTime':0,'weatherIndex':0,'weatherTime':999,'generated':[],'destroyed':[],'collected':[],'people':[],'zombies':[],'drops':[],'supplies':{'water':4,'food':4,'wood':10,'parts':3,'bandages':2,'fuel':1,'molotov':2},'groundWetness':0,'spawnTime':100,'fires':[]}
fixture['generated']=[f'pressure:{i}:{j}' for i in range(int(x//56)-3,int(x//56)+4) for j in range(int(z//56)-3,int(z//56)+4)]
with sync_playwright() as a:
 b=a.chromium.launch(executable_path=os.environ.get('DAWN_CHROMIUM',shutil.which('chromium')),args=['--enable-unsafe-swiftshader','--no-sandbox','--mute-audio']);p=b.new_page(offline=True,viewport={'width':int(os.environ.get('DAWN_WIDTH','800')),'height':int(os.environ.get('DAWN_HEIGHT','580'))});p.set_default_timeout(240000)
 errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.on('console',lambda m:errors.append(m.text[:2500]) if m.type=='error' or 'Unable to compile effect' in m.text else None)
 def serve(r):
  path=urlparse(r.request.url).path.removeprefix('/next/').lstrip('/') or 'index.html';f=root/path
  r.fulfill(path=f,content_type=mimetypes.guess_type(str(f))[0] or 'application/octet-stream') if f.is_file() else r.fulfill(status=404,body='not found: '+path)
 p.route('http://localhost/**',serve)
 p.add_init_script('Object.defineProperty(window,"AudioContext",{value:undefined});Object.defineProperty(window,"webkitAudioContext",{value:undefined});localStorage.setItem("ds.mute","true");localStorage.setItem("ds.render",'+json.dumps(mode)+');localStorage.setItem("ds.shadows","'+os.environ.get('DAWN_SHADOWS','true')+'");localStorage.setItem("ds.quality",'+json.dumps(quality)+');localStorage.setItem("ds.grain","false"); if(!localStorage.getItem("ds.save.2")){const fixture='+json.dumps(fixture)+';fixture.savedRevision=Date.now();localStorage.setItem("ds.save.2",JSON.stringify(fixture));}')
 p.add_init_script('''window.visualProof={active:false,frames:[],calls:0,triangles:0};const raf=window.requestAnimationFrame;window.requestAnimationFrame=function(cb){return raf.call(this,t=>{if(!visualProof.active)return cb(t);const calls=visualProof.calls,tri=visualProof.triangles;try{return cb(t)}finally{const n=visualProof.calls-calls;if(n>0)visualProof.frames.push({calls:n,triangles:visualProof.triangles-tri});}});};const q=WebGL2RenderingContext.prototype;for(const n of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){const f=q[n];q[n]=function(...args){if(visualProof.active){visualProof.calls++;const elements=n.includes('Elements');const instances=n.endsWith('Instanced')?args[elements?4:3]:1;if(args[0]===this.TRIANGLES)visualProof.triangles+=args[elements?1:2]*instances/3;}return f.apply(this,args);};}''')
 p.add_init_script(r"""window.wardProof={frame:[],rects:[],active:false};const q=CanvasRenderingContext2D.prototype,rr=q.roundRect,fill=q.fill,clear=q.fillRect;let pending=null;
 q.fillRect=function(...args){if(this.canvas.id==="compatibility-canvas"&&wardProof.active&&args[0]===0&&args[1]===0&&args[2]===this.canvas.width&&args[3]===this.canvas.height){if(wardProof.rects.length)wardProof.frame=wardProof.rects;wardProof.rects=[];}return clear.apply(this,args);};
 q.roundRect=function(x,y,w,h,...args){if(this.canvas.id==="compatibility-canvas"&&wardProof.active)pending=[x,y,w,h];return rr.call(this,x,y,w,h,...args);};
 q.fill=function(...args){if(pending&&this.canvas.id==="compatibility-canvas"&&wardProof.active){wardProof.rects.push([...pending,this.fillStyle]);pending=null;}return fill.apply(this,args);};
 """)
 p.goto('http://localhost/next/?renderer=webgl',wait_until='domcontentloaded');p.get_by_text('ПРОДОЛЖИТЬ',exact=True).click();p.wait_for_selector('#hud');print('HUD',p.locator('#worldInfo').text_content(),flush=True)
 if mode=='canvas':p.wait_for_function("document.querySelector('#game').dataset.renderer==='canvas'",polling=500)
 else:p.wait_for_function("document.querySelector('#game').dataset.rendererStatus==='webgl'",polling=500)
 p.keyboard.press('j');p.get_by_text("Продолжить сюжет после аварии",exact=True).click();p.get_by_text("Подтвердить пропуск поездки",exact=True).click()
 p.get_by_role('heading',name="ДВА МЕСЯЦА",exact=False).wait_for()
 if os.environ.get('DAWN_MIN_PROGRESS'):
  p.wait_for_function("v=>parseFloat(document.querySelector('#film').style.getPropertyValue('--film-progress'))>=v",arg=float(os.environ['DAWN_MIN_PROGRESS']),polling=100)
 p.get_by_role('button',name="Пауза",exact=True).click()
 # Paused first actual ward frame, capture existing Canvas/native output.
 p.evaluate('wardProof.active=true;visualProof.active=true')
 if mode=='canvas':p.wait_for_function('wardProof.rects.length>0',polling=500)
 else:p.wait_for_function("document.querySelector('#game').dataset.rendererStatus==='webgl'&&visualProof.calls>0",polling=500)
 rects=p.evaluate('wardProof.frame.length?wardProof.frame:wardProof.rects')
 if mode=='canvas':
  # Actor skin is brown; rounded fabric and hair existed even in the broken
  # release. Require exposed skin geometry, not only a successful screenshot.
  skin=[r for r in rects if len(r[-1])==7 and int(r[-1][1:3],16)-int(r[-1][3:5],16)>20 and int(r[-1][3:5],16)-int(r[-1][5:7],16)>8]
  assert len(skin)>=3,rects
 else:
  assert p.evaluate('visualProof.calls')>0
 print('WARD',p.locator('#film').get_attribute('style'),p.locator('#game').get_attribute('data-renderer'),rects,p.evaluate('visualProof.frames.slice(-3)'),flush=True)
 p.screenshot(path=os.environ['DAWN_SHOT']);p.evaluate('wardProof.active=false;visualProof.active=false')
 p.keyboard.press('Escape');p.wait_for_selector('#film',state='detached')
 p.wait_for_function("document.querySelector('#wave')?.innerText.includes('Лазарет лагеря')",polling=500)
 print('SKIP',p.locator('#worldInfo').text_content(),flush=True)
 p.screenshot(path=os.environ['DAWN_SHOT'].replace('.png','-camp.png'))
 assert not errors,errors;print('PASS',scene,mode,quality,'errors',errors,flush=True);b.close()
