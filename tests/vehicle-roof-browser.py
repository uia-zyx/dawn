"""Built-game WebGL fixed city drive view for roof cutaway regression."""
import json,mimetypes,os,shutil,statistics
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
root=Path(os.environ.get('DAWN_DIST',Path(__file__).resolve().parents[1]/'dist-next'))
quality=os.environ.get('DAWN_QUALITY','low')
expect_recovery=os.environ.get('DAWN_EXPECT_RECOVERY','1')=='1'
x,z=map(float,os.environ.get("DAWN_QUALITY_POSITION","-48,25.35").split(","))
fixture={'version':2,'layout':4,'seed':'dawn','episode':{'step':1},'player':{'x':x,'z':z,'angle':0,'hp':100,'step':0,'stamina':100,'meds':2,'car':-1,'invincible':60}, 'cars':[],'choices':[],'ending':'','weapons':[[12,None],[30,150],[6,42],[5,35],[1,24],[1,16]],'currentWeapon':0,'elapsed':9,'dayTime':13.2,'kills':0,'wave':0,'waveTime':0,'weatherIndex':0,'weatherTime':999,'generated':[],'destroyed':[],'collected':[],'people':[],'zombies':[],'drops':[],'supplies':{'water':4,'food':4,'wood':10,'parts':3,'bandages':2,'fuel':1,'molotov':2},'groundWetness':0,'spawnTime':100,'fires':[]}
fixture['cars']=[{'x':x,'z':z,'angle':-1.5707963267948966,'hp':160,'maxHp':160,'color':0x346d80,'speed':0,'vx':0,'vz':0,'hitCD':0,'fuel':100,'style':'sedan','episodeRole':'dacha'}]
fixture['player'].update(car=0,angle=-1.5707963267948966)
with sync_playwright() as a:
 b=a.chromium.launch(executable_path=os.environ.get('DAWN_CHROMIUM',shutil.which('chromium')),args=['--enable-unsafe-swiftshader','--no-sandbox']);p=b.new_page(offline=True,viewport={'width':640,'height':480});p.set_default_timeout(240000)
 errors=[];p.on('pageerror',lambda e:(errors.append(str(e)),print('PAGEERROR',str(e),flush=True)))
 def serve(r):
  path=urlparse(r.request.url).path.removeprefix('/next/').lstrip('/') or 'index.html';f=root/path
  if not f.is_file():return r.fulfill(status=404,body='not found: '+path)
  r.fulfill(path=f,content_type=mimetypes.guess_type(str(f))[0] or 'application/octet-stream')
 p.route('http://localhost/**',serve)
 p.add_init_script('localStorage.setItem("ds.shadows","false");localStorage.setItem("ds.quality",'+json.dumps(quality)+');localStorage.setItem("ds.grain","false"); if(!localStorage.getItem("ds.save.2")){const fixture='+json.dumps(fixture)+';fixture.savedRevision=Date.now();localStorage.setItem("ds.save.2",JSON.stringify(fixture));}')
 p.add_init_script('''window.qualityProof={active:false,frames:[],calls:0,triangles:0};const raf=window.requestAnimationFrame;window.requestAnimationFrame=function(cb){return raf.call(this,t=>{if(!qualityProof.active)return cb(t);const start=performance.now(),calls=qualityProof.calls,tri=qualityProof.triangles;try{return cb(t)}finally{const n=qualityProof.calls-calls;if(n>0)qualityProof.frames.push({calls:n,triangles:qualityProof.triangles-tri,cpu:performance.now()-start});}});};const q=WebGL2RenderingContext.prototype;for(const n of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){const f=q[n];q[n]=function(...args){if(qualityProof.active){qualityProof.calls++;const elements=n.includes('Elements');const instances=n.endsWith('Instanced')?args[elements?4:3]:1;if(args[0]===this.TRIANGLES)qualityProof.triangles+=args[elements?1:2]*instances/3;}return f.apply(this,args);};}''')
 p.goto('http://localhost/next/?renderer=webgl',wait_until='domcontentloaded');p.get_by_text('ПРОДОЛЖИТЬ',exact=True).click();p.wait_for_selector('#hud');print('HUD',p.locator('#worldInfo').text_content(),flush=True)
 p.wait_for_function("document.querySelector('#game').dataset.rendererStatus==='webgl'",polling=500)
 p.evaluate('qualityProof.active=true');p.wait_for_function('qualityProof.frames.length>=5',polling=500);p.evaluate('qualityProof.active=false')
 frames=p.evaluate('qualityProof.frames');pos=p.locator('#worldInfo').evaluate('(m)=>({x:+m.dataset.worldX,z:+m.dataset.worldZ})');print('POSITION',pos,flush=True)
 if os.environ.get('DAWN_QUALITY_SHOT'):p.screenshot(path=os.environ['DAWN_QUALITY_SHOT'])
 p.keyboard.press('Escape');p.get_by_text('ПРОДОЛЖИТЬ',exact=True).wait_for();save=p.evaluate("JSON.parse(localStorage.getItem('ds.save.2'))")
 d=((save['player']['x']-x)**2+(save['player']['z']-z)**2)**.5
 assert save['player']['hp']==100 and save['cars'][save['player']['car']]['hp']==160 and not errors and len(frames)>=5,(save['player'],errors)
 assert d<.05,(d,save['player'])
 result={'quality':quality,'position':pos,'savedPosition':[save['player']['x'],save['player']['z']],'restoreDistance':d,'frames':len(frames),'drawCallsMean':statistics.mean(f['calls'] for f in frames),'submittedTrianglesMean':statistics.mean(f['triangles'] for f in frames),'renderer':p.locator('#game').get_attribute('data-renderer'),'errors':errors}
 print('PASS',json.dumps(result),flush=True);b.close()
