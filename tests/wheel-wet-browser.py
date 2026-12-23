"""Drive the actual saved car on wet pavement or mud, observe real sprite mesh draw counts and coordinates."""
import json,mimetypes,os,shutil,math
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
root=Path(os.environ['DAWN_DIST']);quality=os.environ.get('DAWN_QUALITY','medium');scene=os.environ.get('DAWN_SURFACE','pavement')
x,z,angle=(-143,-76,math.pi/2) if scene=='pavement' else (-906,-973,0)
speed=5.0 if scene=='pavement' else 3.0
car={'x':x,'z':z,'angle':angle,'speed':speed,'vx':math.sin(angle)*speed,'vz':math.cos(angle)*speed,'hp':160,'maxHp':160,'color':0x4072ba,'hitCD':0,'fuel':70,'style':'sedan','wheelsLost':int(os.environ.get('DAWN_MISSING','0')),'looseWheels':[],'panels':{'left':0,'right':0,'front':0,'rear':0},'fire':0,'waterlog':0,'exploded':False,'bog':{'sink':0,'release':0,'last':0}}
fixture={'version':2,'layout':4,'seed':'dawn','player':{'x':x,'z':z,'angle':angle,'hp':100,'step':0,'stamina':100,'meds':2,'car':0,'invincible':60}, 'cars':[car],'choices':[],'ending':'','weapons':[[12,None],[30,150],[6,42],[5,35],[1,24],[1,16]],'currentWeapon':0,'elapsed':9,'dayTime':13.1,'kills':0,'wave':0,'waveTime':0,'weatherIndex':1,'weatherTime':999,'generated':["pressure:%i:%i"%(i,j) for i in range(math.floor(x/56)-3,math.floor(x/56)+4) for j in range(math.floor(z/56)-3,math.floor(z/56)+4)],'destroyed':[],'collected':[],'people':[],'zombies':[],'drops':[],'supplies':{'water':4,'food':4,'wood':10,'parts':3,'bandages':2,'fuel':1,'molotov':2},'groundWetness':.90,'spawnTime':100,'fires':[],'flashlight':False}
with sync_playwright() as a:
 b=a.chromium.launch(executable_path=os.environ.get('DAWN_CHROMIUM',shutil.which('chromium')),args=['--enable-unsafe-swiftshader','--no-sandbox']);p=b.new_page(offline=True,viewport={'width':int(os.environ.get('DAWN_WIDTH','800')),'height':int(os.environ.get('DAWN_HEIGHT','580'))});p.set_default_timeout(240000)
 errors=[]
 def err(m):errors.append(str(m)[:2500]);print("ERROR",str(m)[:2500],flush=True)
 p.on('pageerror',err);p.on('console',lambda m:err(m.text) if m.type=='error' or 'Unable to compile effect' in m.text else None)
 def serve(r):
  path=urlparse(r.request.url).path.removeprefix('/next/').lstrip('/') or 'index.html';f=root/path
  r.fulfill(path=f,content_type=mimetypes.guess_type(str(f))[0] or 'application/octet-stream') if f.is_file() else r.fulfill(status=404,body='not found: '+path)
 p.route('http://localhost/**',serve)
 p.add_init_script('localStorage.setItem("ds.shadows","false");localStorage.setItem("ds.quality",'+json.dumps(quality)+');localStorage.setItem("ds.grain","false");if(!localStorage.getItem("ds.save.2")){const fixture='+json.dumps(fixture)+';fixture.savedRevision=Date.now();localStorage.setItem("ds.save.2",JSON.stringify(fixture));}')
 # Record actual rendered sprite counts plus native indexed draws that bind
 # the established 96x64 effect atlas. This cannot accidentally count rain ribbons.
 p.add_init_script("""window.driveProof={frames:[],spriteDraws:[],tileDraws:[],capture:false,hold:false};const q=WebGL2RenderingContext.prototype,tex=new WeakSet(),bound=new Map(),target=new WeakMap();let unit=0;const at=q.activeTexture,bt=q.bindTexture,ti=q.texImage2D,ts=q.texStorage2D;
 q.activeTexture=function(v){unit=v-this.TEXTURE0;return at.call(this,v)};
 q.bindTexture=function(t,v){if(t===this.TEXTURE_2D)bound.set(unit,v);return bt.call(this,t,v)};
 q.texImage2D=function(...v){if(v.length>=9&&v[3]===96&&v[4]===64){const t=bound.get(unit);if(t)tex.add(t)}return ti.apply(this,v)};
 q.texStorage2D=function(...v){if(v[3]===96&&v[4]===64){const t=bound.get(unit);if(t)tex.add(t)}return ts.apply(this,v)};
 let atlasUV=null;
 const uv=(a)=>{
  if(!(a instanceof Float32Array)||a.length!==1536)return;
  const k=Math.floor(a[0]*3)+3*Math.floor(a[1]*2);
  if(k<0||k>5||Math.abs(a[0]-(k%3+.015)/3)>.0001||Math.abs(a[1]-(Math.floor(k/3)+.015)/2)>.0001||Math.abs(a[2]-(k%3+.985)/3)>.0001)return;
  atlasUV=Array.from(a);
 };
 const bd=q.bufferData,bs=q.bufferSubData;
 q.bufferData=function(t,a,...v){if(t===this.ARRAY_BUFFER)uv(a);return bd.call(this,t,a,...v)};
 q.bufferSubData=function(t,off,a,...v){if(t===this.ARRAY_BUFFER)uv(a);return bs.call(this,t,off,a,...v)};
 const de=q.drawElements,up=q.useProgram,loc=q.getUniformLocation,u1=q.uniform1i,samplers=new WeakMap(),samplerLocations=new WeakMap();let program=null;
 q.useProgram=function(p){program=p;return up.call(this,p)};
 q.getUniformLocation=function(p,name){const l=loc.call(this,p,name);if(l&&name==='diffuseSampler')samplerLocations.set(l,p);return l};
 q.uniform1i=function(l,v){const p=samplerLocations.get(l);if(p)samplers.set(p,v);return u1.call(this,l,v)};
 q.drawElements=function(mode,n,...v){const sampler=program&&samplers.get(program),t=sampler!==undefined&&bound.get(sampler);if(driveProof.capture&&n>0&&n<=192*6&&n%6===0&&t&&tex.has(t)){driveProof.spriteDraws.push(n/6);if(atlasUV){const ids={};for(let i=0;i<n/6;i++){const k=Math.floor(atlasUV[8*i]*3)+3*Math.floor(atlasUV[8*i+1]*2);ids[k]=(ids[k]||0)+1;}driveProof.tileDraws.push(ids);}}return de.call(this,mode,n,...v)};
 const raf=window.requestAnimationFrame;window.requestAnimationFrame=function(fn){return raf.call(this,t=>{if(driveProof.hold)return;const r=fn(t);if(driveProof.capture){const w=document.querySelector('#worldInfo'),g=document.querySelector('#game'),a=document.querySelector('#ammo');if(w&&g&&a){const row={x:+w.dataset.worldX,z:+w.dataset.worldZ,speed:parseFloat(a.textContent),effects:+(g.dataset.effectSprites||0),time:document.querySelector('#gameClock')?.textContent};driveProof.frames.push(row);}}return r;});};
 """)
 p.goto('http://localhost/next/?renderer=webgl',wait_until='domcontentloaded');p.get_by_text('ПРОДОЛЖИТЬ',exact=True).click();p.wait_for_selector('#carHealth');print('HUD',p.locator('#worldInfo').text_content(),p.locator('#ammo').text_content(),flush=True)
 p.evaluate('driveProof.capture=true')
 p.keyboard.down('w')
 try:
  p.wait_for_function("args=>{const f=driveProof.frames.at(-1),start=driveProof.frames[0];return f&&start&&Math.hypot(f.x-args[0],f.z-args[1])>=args[2]&&f.speed>=args[3]&&document.querySelector('#game').dataset.rendererStatus==='webgl'&&(!args[4]||f.effects>0)}",arg=[x,z,float(os.environ.get('DAWN_MIN_TRAVEL','4')),float(os.environ.get('DAWN_MIN_SPEED','6')),os.environ.get('DAWN_EXPECT_SPRAY','0')=='1'],polling=250,timeout=240000)
  p.evaluate('driveProof.hold=true;driveProof.capture=false')
  rows=p.evaluate('driveProof.frames');draws=p.evaluate('driveProof.spriteDraws');tiles=p.evaluate('driveProof.tileDraws');print('DRIVE',scene,quality,rows[:4],rows[-8:],'maxEffects',max(r['effects'] for r in rows),'native atlas draws',draws[-20:],'atlas tiles',tiles[-20:],'errors',errors,flush=True)
  assert not errors
  assert p.locator('#game').get_attribute('data-renderer')=='webgl'
  assert not p.locator('#stats').get_by_text('КУЗОВ ДЕФОРМИРОВАН',exact=False).count()
  info=p.locator('#game').evaluate('(g)=>({w:g.width,h:g.height,renderer:g.dataset.renderer})');print('NATIVE_RENDER',info,'screenSpeed',p.locator('#ammo').text_content(),flush=True)
  p.screenshot(path=os.environ['DAWN_SHOT'])
  expected=os.environ.get('DAWN_EXPECT_SPRAY','0')=='1'
  assert max(r['effects'] for r in rows)<=(96 if quality=='low' else 192),rows
  assert draws and tiles,'no native atlas draws/UV observed'
  assert any(r.get('1' if expected else '0',0)>0 for r in tiles),tiles
  assert not any(r.get('0' if expected else '1',0)>0 for r in tiles),tiles
 finally:p.keyboard.up('w')
 b.close()
