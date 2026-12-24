"""Native WebGL morning waterfront fog color while game time is held by warmup."""
import json,mimetypes,os,shutil
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
root=Path(os.environ['DAWN_DIST']);quality=os.environ.get('DAWN_QUALITY','high');scene='shore-fog-color';x,z,hour=-889,-995,float(os.environ.get('DAWN_HOUR','6.75'))
fixture={'version':2,'layout':4,'seed':'dawn','player':{'x':x,'z':z,'angle':0,'hp':100,'step':0,'stamina':100,'meds':2,'car':-1,'invincible':60}, 'cars':[],'choices':[],'ending':'','weapons':[[12,None],[30,150],[6,42],[5,35],[1,24],[1,16]],'currentWeapon':0,'elapsed':9,'dayTime':hour,'kills':0,'wave':0,'waveTime':0,'weatherIndex':0,'weatherTime':999,'generated':[],'destroyed':[],'collected':[],'people':[],'zombies':[],'drops':[],'supplies':{'water':4,'food':4,'wood':10,'parts':3,'bandages':2,'fuel':1,'molotov':2},'groundWetness':0,'spawnTime':100,'fires':[]}
fixture['generated']=[f'pressure:{i}:{j}' for i in range(int(x//56)-3,int(x//56)+4) for j in range(int(z//56)-3,int(z//56)+4)]
with sync_playwright() as a:
 b=a.chromium.launch(executable_path=os.environ.get('DAWN_CHROMIUM',shutil.which('chromium')),args=['--enable-unsafe-swiftshader','--no-sandbox','--mute-audio']);p=b.new_page(offline=True,viewport={'width':int(os.environ.get('DAWN_WIDTH','800')),'height':int(os.environ.get('DAWN_HEIGHT','580'))});p.set_default_timeout(240000)
 errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.on('console',lambda m:errors.append(m.text[:2500]) if m.type=='error' or 'Unable to compile effect' in m.text else None)
 def serve(r):
  path=urlparse(r.request.url).path.removeprefix('/next/').lstrip('/') or 'index.html';f=root/path
  r.fulfill(path=f,content_type=mimetypes.guess_type(str(f))[0] or 'application/octet-stream') if f.is_file() else r.fulfill(status=404,body='not found: '+path)
 p.route('http://localhost/**',serve)
 p.add_init_script('localStorage.setItem("ds.shadows","'+os.environ.get('DAWN_SHADOWS','true')+'");localStorage.setItem("ds.quality",'+json.dumps(quality)+');localStorage.setItem("ds.grain","false"); if(!localStorage.getItem("ds.save.2")){const fixture='+json.dumps(fixture)+';fixture.savedRevision=Date.now();localStorage.setItem("ds.save.2",JSON.stringify(fixture));}')
 p.add_init_script('''window.visualProof={active:false,frames:[],calls:0,triangles:0};const raf=window.requestAnimationFrame;window.requestAnimationFrame=function(cb){return raf.call(this,t=>{if(!visualProof.active)return cb(t);const calls=visualProof.calls,tri=visualProof.triangles;try{return cb(t)}finally{const n=visualProof.calls-calls;if(n>0)visualProof.frames.push({calls:n,triangles:visualProof.triangles-tri});}});};const q=WebGL2RenderingContext.prototype;for(const n of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){const f=q[n];q[n]=function(...args){if(visualProof.active){visualProof.calls++;const elements=n.includes('Elements');const instances=n.endsWith('Instanced')?args[elements?4:3]:1;if(args[0]===this.TRIANGLES)visualProof.triangles+=args[elements?1:2]*instances/3;}return f.apply(this,args);};}''')
 p.add_init_script(r"""window.fogProof={frames:[],last:null,firstReady:null};window.freezeFog=false;window.holdFirstFog=true;const raf=window.requestAnimationFrame;window.requestAnimationFrame=function(cb){return raf.call(this,function again(t){if(freezeFog)return raf.call(window,again);const v=cb(t);if(holdFirstFog&&fogProof.frames.length){holdFirstFog=false;freezeFog=true;}return v;});};
 const q=WebGL2RenderingContext.prototype,ss=q.shaderSource,lp=q.linkProgram,up=q.useProgram;
 const source=new WeakMap(),programs=new WeakMap(),active=new WeakMap();q.shaderSource=function(sh,s){source.set(sh,s);return ss.call(this,sh,s)};
 q.linkProgram=function(pr){const s=(this.getAttachedShaders(pr)||[]).map(sh=>source.get(sh)||"").join("\n");const r=lp.call(this,pr);if(this.getProgramParameter(pr,this.LINK_STATUS)&&s.includes("DAWN_WATER_TRANSMISSION")){
 const time=this.getUniformLocation(pr,"time"),color=this.getUniformLocation(pr,"fogColor");programs.set(pr,{time,color});}return r;};
 q.useProgram=function(pr){active.set(this,programs.has(pr)?pr:null);return up.call(this,pr);};
 for(const name of ["drawElements","drawArrays","drawElementsInstanced","drawArraysInstanced"]){const f=q[name];if(!f)continue;q[name]=function(...args){
  const pr=active.get(this);if(pr&&fogProof.frames.length<100){const loc=programs.get(pr),time=this.getUniform(pr,loc.time),color=Array.from(this.getUniform(pr,loc.color)),status=document.querySelector('#game')?.dataset.rendererStatus;
   const val={time,color,status};const key=JSON.stringify(val);if(key!==fogProof.last){fogProof.last=key;fogProof.frames.push(val);}}
  return f.apply(this,args);};}
 """)
 p.goto('http://localhost/next/?renderer=webgl',wait_until='domcontentloaded');p.get_by_text('ПРОДОЛЖИТЬ',exact=True).click();p.wait_for_selector('#hud');print('HUD',p.locator('#worldInfo').text_content(),flush=True)
 p.wait_for_function("window.freezeFog&&fogProof.frames.length>=1",polling=500)
 first=p.evaluate("fogProof.frames[0]");print('FIRST',first,flush=True)
 p.screenshot(path=os.environ['DAWN_SHOT'].replace('.png','-first.png'))
 p.evaluate('window.freezeFog=false')
 p.wait_for_function("document.querySelector('#game').dataset.rendererStatus==='webgl'&&fogProof.frames.some(f=>f.time>=9.19)",polling=500)
 p.evaluate('window.freezeFog=true');result=p.evaluate('fogProof.frames')
 print('FOG',result,flush=True)
 steady=next(r for r in result if r['time']>=9.19);delta=max(abs(x-y) for x,y in zip(result[0]['color'],steady['color']))
 if os.environ.get('DAWN_EXPECT_STABLE','1')=='1':assert delta<.002,(result[0],steady,delta)
 else:assert delta>.1,(result[0],steady,delta)
 p.screenshot(path=os.environ['DAWN_SHOT'])
 Path(os.environ['DAWN_SHOT'].replace('.png','.json')).write_text(json.dumps(result,indent=2))
 assert not errors,errors;print('PASS',scene,quality,'errors',errors,flush=True);b.close()
