"""Actual city lamp lighting, native point-light position and hood UBO probe."""
import json,mimetypes,os,shutil
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
root=Path(os.environ['DAWN_DIST']);quality=os.environ.get('DAWN_QUALITY','high');scene=os.environ.get('DAWN_SCENE','forest');x,z=(-870,-1084) if scene=='forest' else (-216,-116.25);hour=float(os.environ['DAWN_HOUR'])
fixture={'version':2,'layout':4,'seed':'dawn','player':{'x':x,'z':z,'angle':0,'hp':100,'step':0,'stamina':100,'meds':2,'car':-1,'invincible':60}, 'cars':[],'choices':[],'ending':'','weapons':[[12,None],[30,150],[6,42],[5,35],[1,24],[1,16]],'currentWeapon':0,'elapsed':9,'dayTime':hour,'kills':0,'wave':0,'waveTime':0,'weatherIndex':0,'weatherTime':999,'generated':[],'destroyed':[],'collected':[],'people':[],'zombies':[],'drops':[],'supplies':{'water':4,'food':4,'wood':10,'parts':3,'bandages':2,'fuel':1,'molotov':2},'groundWetness':0,'spawnTime':100,'fires':[],'flashlight':False}
if scene=='city':fixture['episode']={'step':1}
with sync_playwright() as a:
 b=a.chromium.launch(executable_path=os.environ.get('DAWN_CHROMIUM',shutil.which('chromium')),args=['--enable-unsafe-swiftshader','--no-sandbox']);p=b.new_page(offline=True,viewport={'width':int(os.environ.get('DAWN_WIDTH','800')),'height':int(os.environ.get('DAWN_HEIGHT','580'))});p.set_default_timeout(240000)
 errors=[]
 def failure(msg):
  errors.append(str(msg)[:2500]);print('PAGE ERROR',str(msg)[:2500],flush=True)
 p.on('pageerror',failure);p.on('console',lambda m:failure(m.text) if m.type=='error' or 'Unable to compile effect' in m.text else None)
 def serve(r):
  path=urlparse(r.request.url).path.removeprefix('/next/').lstrip('/') or 'index.html';f=root/path
  r.fulfill(path=f,content_type=mimetypes.guess_type(str(f))[0] or 'application/octet-stream') if f.is_file() else r.fulfill(status=404,body='not found: '+path)
 p.route('http://localhost/**',serve)
 p.add_init_script('localStorage.setItem("ds.shadows","'+os.environ.get('DAWN_SHADOWS','true')+'");localStorage.setItem("ds.quality",'+json.dumps(quality)+');localStorage.setItem("ds.grain","false"); if(!localStorage.getItem("ds.save.2")){const fixture='+json.dumps(fixture)+';fixture.savedRevision=Date.now();localStorage.setItem("ds.save.2",JSON.stringify(fixture));}')
 p.add_init_script('''window.captureHold=false;window.visualProof={active:false,frames:[],calls:0,triangles:0};const raf=window.requestAnimationFrame;window.requestAnimationFrame=function(cb){return raf.call(this,t=>{if(window.captureHold)return;if(!visualProof.active)return cb(t);const calls=visualProof.calls,tri=visualProof.triangles;try{return cb(t)}finally{const n=visualProof.calls-calls;if(n>0)visualProof.frames.push({calls:n,triangles:visualProof.triangles-tri});}});};const q=WebGL2RenderingContext.prototype;for(const n of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){const f=q[n];q[n]=function(...args){if(visualProof.active){visualProof.calls++;const elements=n.includes('Elements');const instances=n.endsWith('Instanced')?args[elements?4:3]:1;if(args[0]===this.TRIANGLES)visualProof.triangles+=args[elements?1:2]*instances/3;}return f.apply(this,args);};}''')
 p.add_init_script("""window.moonProbe={vectors:[],seen:{},lamps:[],hood:[]};const q=WebGL2RenderingContext.prototype;
 const check=(ctx,target,data,offset=0,length=0)=>{if(target!==ctx.UNIFORM_BUFFER||!(data instanceof Float32Array)||data.length>256)return;const end=length?Math.min(data.length,offset+length):data.length;
 for(let i=offset;i+3<end;i+=4){const x=data[i],y=data[i+1],z=data[i+2],w=data[i+3];if(Math.abs(z+109.72)<.01&&Math.abs(y-3.41)<.1&&Math.abs(x+222)<1&&Math.abs(w)<.001){const v=[x,y,z,w].map(v=>Math.round(v*1e5)/1e5);if(!moonProbe.lamps.some(q=>q.join(',')===v.join(',')))moonProbe.lamps.push(v);}
 if(Math.abs(x-15)<.001&&Math.abs(y-1/225)<.00001&&Math.abs(z-.4)<.001&&Math.abs(w-.025)<.001)moonProbe.hood.push([x,y,z,w]);
 if(Math.abs(y+Math.sin(.17))<.002&&Math.abs(Math.hypot(x,y,z)-1)<.002&&Math.abs(w-1)<.001){const v=[x,y,z,w].map(v=>Math.round(v*1e6)/1e6),key=v.join(',');if(!moonProbe.seen[key]){moonProbe.seen[key]=1;moonProbe.vectors.push(v);}}}};
 const bd=q.bufferData,bs=q.bufferSubData;q.bufferData=function(target,data,...args){check(this,target,data,typeof args[1]==='number'?args[1]:0,typeof args[2]==='number'?args[2]:0);return bd.call(this,target,data,...args);};q.bufferSubData=function(target,off,data,...args){check(this,target,data,typeof args[0]==='number'?args[0]:0,typeof args[1]==='number'?args[1]:0);return bs.call(this,target,off,data,...args);};""")
 p.goto('http://localhost/next/?renderer=webgl' ,wait_until='domcontentloaded');p.get_by_text('ПРОДОЛЖИТЬ',exact=True).click();p.wait_for_selector('#hud');print('HUD',p.locator('#worldInfo').text_content(),flush=True)
 p.wait_for_function("document.querySelector('#game').dataset.rendererStatus==='webgl'",polling=500)
 p.evaluate('visualProof.active=true');p.wait_for_function('visualProof.frames.length>=3',polling=500);p.evaluate('visualProof.active=false; window.captureHold=true')
 info=p.locator('#game').evaluate('(g)=>({w:g.width,h:g.height,renderer:g.dataset.renderer,chosen:g.dataset.backendSelection})');frames=p.evaluate('visualProof.frames');print('PASS',scene,quality,info,frames,'clock',p.locator('#gameClock').text_content(),'moon',p.evaluate('moonProbe.vectors'),'errors',errors,flush=True)
 assert info['renderer']=='webgl' and not errors
 vectors=p.evaluate('moonProbe.vectors');assert vectors, 'directional-light UBO was not observed'
 smooth=os.environ.get('DAWN_EXPECT_SMOOTH','1')=='1';clock=p.locator('#gameClock').text_content()
 if smooth:assert all(abs(v[0])<.05 and v[2]<-.97 for v in vectors),vectors
 else:assert all((v[0]>.8 if hour>12 else v[0]<-.8) for v in vectors),vectors
 assert clock.startswith('23:') if hour>12 else clock.startswith('00:'),clock
 lamp=p.evaluate('moonProbe.lamps');hood=p.evaluate('moonProbe.hood');
 print('LAMP',lamp,'HOOD',hood[:5],flush=True)
 if os.environ.get('DAWN_EXPECT_HOOD','1')=='1':
  assert any(abs(v[0]+221.58)<.02 and abs(v[1]-3.41)<.02 for v in lamp),lamp
  assert hood,'native point light hood UBO not observed'
 else:
  assert any(abs(v[0]+222.68)<.02 for v in lamp),lamp
  assert not hood
 p.screenshot(path=os.environ['DAWN_SHOT']);print('CAPTURE',p.locator('#gameClock').text_content(),p.evaluate('moonProbe.vectors'),flush=True);b.close()
