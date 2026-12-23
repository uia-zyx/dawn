"""Actual alpine scene, shader and native draw evidence; read-only audit."""
import json,mimetypes,os,shutil
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
root=Path(os.environ['DAWN_DIST']);quality=os.environ.get('DAWN_QUALITY','high');scene=os.environ.get('DAWN_SCENE','forest');x,z=(368242,-42026) if scene=='snowline' else (368184.5,-42153.5);hour=float(os.environ.get('DAWN_HOUR','8.4'));weather=int(os.environ.get('DAWN_WEATHER','2'))
fixture={'version':2,'layout':4,'seed':'dawn','player':{'x':x,'z':z,'angle':0,'hp':100,'step':0,'stamina':100,'meds':2,'car':-1,'invincible':60}, 'cars':[],'choices':[],'ending':'','weapons':[[12,None],[30,150],[6,42],[5,35],[1,24],[1,16]],'currentWeapon':0,'elapsed':9,'dayTime':hour,'kills':0,'wave':0,'waveTime':0,'weatherIndex':weather,'weatherTime':999,'generated':[],'destroyed':[],'collected':[],'people':[],'zombies':[],'drops':[],'supplies':{'water':4,'food':4,'wood':10,'parts':3,'bandages':2,'fuel':1,'molotov':2},'groundWetness':.48 if weather else 0,'spawnTime':100,'fires':[],'flashlight':False}
fixture['generated']=[f'pressure:{i}:{j}' for i in range(int(x//56)-3,int(x//56)+4) for j in range(int(z//56)-3,int(z//56)+4)]
with sync_playwright() as a:
 b=a.chromium.launch(executable_path=os.environ.get('DAWN_CHROMIUM',shutil.which('chromium')),args=['--enable-unsafe-swiftshader','--no-sandbox']);p=b.new_page(offline=True,viewport={'width':int(os.environ.get('DAWN_WIDTH','800')),'height':int(os.environ.get('DAWN_HEIGHT','580'))});p.set_default_timeout(240000)
 errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.on('console',lambda m:errors.append(m.text[:2500]) if m.type=='error' or 'Unable to compile effect' in m.text else None)
 def serve(r):
  path=urlparse(r.request.url).path.removeprefix('/next/').lstrip('/') or 'index.html';f=root/path
  r.fulfill(path=f,content_type=mimetypes.guess_type(str(f))[0] or 'application/octet-stream') if f.is_file() else r.fulfill(status=404,body='not found: '+path)
 p.route('http://localhost/**',serve)
 p.add_init_script('localStorage.setItem("ds.shadows","'+os.environ.get('DAWN_SHADOWS','true')+'");localStorage.setItem("ds.quality",'+json.dumps(quality)+');localStorage.setItem("ds.grain","false"); if(!localStorage.getItem("ds.save.2")){const fixture='+json.dumps(fixture)+';fixture.savedRevision=Date.now();localStorage.setItem("ds.save.2",JSON.stringify(fixture));}')
 p.add_init_script('''window.captureHold=false;window.visualProof={active:false,frames:[],calls:0,triangles:0};const raf=window.requestAnimationFrame;window.requestAnimationFrame=function(cb){return raf.call(this,t=>{if(window.captureHold)return;if(!visualProof.active)return cb(t);const calls=visualProof.calls,tri=visualProof.triangles;try{return cb(t)}finally{const n=visualProof.calls-calls;if(n>0)visualProof.frames.push({calls:n,triangles:visualProof.triangles-tri});}});};const q=WebGL2RenderingContext.prototype;for(const n of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){const f=q[n];q[n]=function(...args){if(visualProof.active){visualProof.calls++;const elements=n.includes('Elements');const instances=n.endsWith('Instanced')?args[elements?4:3]:1;if(args[0]===this.TRIANGLES)visualProof.triangles+=args[elements?1:2]*instances/3;}return f.apply(this,args);};}''')
 p.add_init_script("""window.snowProof={shader:false,draws:0,programs:0};const gl=WebGL2RenderingContext.prototype,shaders=new WeakSet(),programs=new WeakSet();let active=null;const ss=gl.shaderSource,as=gl.attachShader,up=gl.useProgram,de=gl.drawElements;
 gl.shaderSource=function(sh,s){if(s.includes('dawnWinterV')&&s.includes('dawnWeatherFrost')&&s.includes('snowShelf')){snowProof.shader=true;shaders.add(sh)}return ss.call(this,sh,s)};
 gl.attachShader=function(pr,sh){if(shaders.has(sh)){programs.add(pr);snowProof.programs++}return as.call(this,pr,sh)};
 gl.useProgram=function(pr){active=pr;return up.call(this,pr)};
 gl.drawElements=function(...args){if(active&&programs.has(active))snowProof.draws++;return de.apply(this,args)};
 """)
 p.goto('http://localhost/next/?renderer=webgl' ,wait_until='domcontentloaded');p.get_by_text('ПРОДОЛЖИТЬ',exact=True).click();p.wait_for_selector('#hud');print('HUD',p.locator('#worldInfo').text_content(),flush=True)
 p.wait_for_function("document.querySelector('#game').dataset.rendererStatus==='webgl'",polling=500)
 p.evaluate('visualProof.active=true')
 p.wait_for_function('visualProof.frames.length>=3&&snowProof.draws>3',polling=500)
 p.evaluate('visualProof.active=false;window.captureHold=true')
 info=p.locator('#game').evaluate('(g)=>({w:g.width,h:g.height,renderer:g.dataset.renderer,chosen:g.dataset.backendSelection})')
 proof=p.evaluate('snowProof');frames=p.evaluate('visualProof.frames')
 print('ALPINE',scene,weather,quality,info,frames,'clock',p.locator('#gameClock').text_content(),'HUD',p.locator('#worldInfo').text_content(),'proof',proof,'errors',errors,flush=True)
 assert info['renderer']=='webgl' and not errors and proof['shader'] and proof['draws']>3
 p.screenshot(path=os.environ['DAWN_SHOT']);b.close()
