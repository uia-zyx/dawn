"""Actual saved storm/rain initialization. Observe native rain uniforms, draw calls, and matched scene."""
import json,mimetypes,os,shutil
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
root=Path(os.environ['DAWN_DIST']);quality=os.environ.get('DAWN_QUALITY','high');scene=os.environ.get('DAWN_SCENE','forest');x,z=(-881,-1075) if scene=='forest' else (-103,-77);hour=float(os.environ.get('DAWN_HOUR','13.1'));weather=int(os.environ.get('DAWN_WEATHER','4'))
fixture={'version':2,'layout':4,'seed':'dawn','player':{'x':x,'z':z,'angle':0,'hp':100,'step':0,'stamina':100,'meds':2,'car':-1,'invincible':60}, 'cars':[],'choices':[],'ending':'','weapons':[[12,None],[30,150],[6,42],[5,35],[1,24],[1,16]],'currentWeapon':0,'elapsed':9,'dayTime':hour,'kills':0,'wave':0,'waveTime':0,'weatherIndex':weather,'weatherTime':999,'generated':[],'destroyed':[],'collected':[],'people':[],'zombies':[],'drops':[],'supplies':{'water':4,'food':4,'wood':10,'parts':3,'bandages':2,'fuel':1,'molotov':2},'groundWetness':.73 if weather else 0,'spawnTime':100,'fires':[],'flashlight':False}
if scene=='city':fixture['episode']={'step':1}
with sync_playwright() as a:
 b=a.chromium.launch(executable_path=os.environ.get('DAWN_CHROMIUM',shutil.which('chromium')),args=['--enable-unsafe-swiftshader','--no-sandbox']);p=b.new_page(offline=True,viewport={'width':int(os.environ.get('DAWN_WIDTH','800')),'height':int(os.environ.get('DAWN_HEIGHT','580'))});p.set_default_timeout(240000)
 errors=[]
 def err(m):errors.append(str(m)[:2500]);print("ERROR",str(m)[:2500],flush=True)
 p.on('pageerror',err);p.on('console',lambda m:err(m.text) if m.type=='error' or 'Unable to compile effect' in m.text else None)
 def serve(r):
  path=urlparse(r.request.url).path.removeprefix('/next/').lstrip('/') or 'index.html';f=root/path
  r.fulfill(path=f,content_type=mimetypes.guess_type(str(f))[0] or 'application/octet-stream') if f.is_file() else r.fulfill(status=404,body='not found: '+path)
 p.route('http://localhost/**',serve)
 p.add_init_script('localStorage.setItem("ds.shadows","'+os.environ.get('DAWN_SHADOWS','true')+'");localStorage.setItem("ds.quality",'+json.dumps(quality)+');localStorage.setItem("ds.grain","false"); if(!localStorage.getItem("ds.save.2")){const fixture='+json.dumps(fixture)+';fixture.savedRevision=Date.now();localStorage.setItem("ds.save.2",JSON.stringify(fixture));}')
 p.add_init_script('''window.captureHold=false;window.visualProof={active:false,frames:[],calls:0,triangles:0};const raf=window.requestAnimationFrame;window.requestAnimationFrame=function(cb){return raf.call(this,t=>{if(window.captureHold)return;if(!visualProof.active)return cb(t);const calls=visualProof.calls,tri=visualProof.triangles;try{return cb(t)}finally{const n=visualProof.calls-calls;if(n>0)visualProof.frames.push({calls:n,triangles:visualProof.triangles-tri});}});};const q=WebGL2RenderingContext.prototype;for(const n of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){const f=q[n];q[n]=function(...args){if(visualProof.active){visualProof.calls++;const elements=n.includes('Elements');const instances=n.endsWith('Instanced')?args[elements?4:3]:1;if(args[0]===this.TRIANGLES)visualProof.triangles+=args[elements?1:2]*instances/3;}return f.apply(this,args);};}''')
 p.add_init_script("""window.rainProof={shower:[],nearPlayer:[]};const gl=WebGL2RenderingContext.prototype,locations=new WeakMap();const loc=gl.getUniformLocation,u4=gl.uniform4f,u4v=gl.uniform4fv;
 gl.getUniformLocation=function(program,name){const l=loc.call(this,program,name);if(l&&['shower','nearPlayer'].includes(name))locations.set(l,name);return l;};
 const log=(l,v)=>{const name=locations.get(l);if(name&&v.length>=4&&rainProof[name].length<200)rainProof[name].push([...v].slice(0,4));};
 gl.uniform4f=function(l,x,y,z,w){log(l,[x,y,z,w]);return u4.call(this,l,x,y,z,w)};
 gl.uniform4fv=function(l,value,...args){log(l,value);return u4v.call(this,l,value,...args)};
 """)
 p.goto('http://localhost/next/?renderer=webgl' ,wait_until='domcontentloaded');p.get_by_text('ПРОДОЛЖИТЬ',exact=True).click();p.wait_for_selector('#hud');print('HUD',p.locator('#worldInfo').text_content(),flush=True)
 p.wait_for_function("document.querySelector('#game').dataset.rendererStatus==='webgl'",polling=500)
 p.evaluate('visualProof.active=true')
 p.wait_for_function('visualProof.frames.length>=3&&rainProof.shower.length>0',polling=500)
 p.evaluate('visualProof.active=false;window.captureHold=true')
 info=p.locator('#game').evaluate('(g)=>({w:g.width,h:g.height,renderer:g.dataset.renderer,chosen:g.dataset.backendSelection})')
 proof=p.evaluate('rainProof');frames=p.evaluate('visualProof.frames')
 print('PASS',scene,weather,quality,info,frames,'clock',p.locator('#gameClock').text_content(),'rain',proof,'errors',errors,flush=True)
 assert info['renderer']=='webgl' and not errors
 assert proof['shower'] and proof['nearPlayer']
 first=proof['shower'][0]
 if os.environ.get('DAWN_EXPECT_INITIALIZED','1')=='1':
  assert abs(first[1]-(6 if weather==4 else 2.2))<.025,first
  assert abs(first[2]-(1 if weather==4 else .76))<.025,first
 else:
  assert first[1]<3 and first[2]<.82,first
 p.screenshot(path=os.environ['DAWN_SHOT']);print('CAPTURE',p.locator('#gameClock').text_content(),flush=True);b.close()
