"""Capture actual gameplay frames under matched camera, seed and weather.
Can use either the old single-file build or the hosted Dawn Next build.
WebGPU is not forced through software emulation."""
from copy import deepcopy
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
from episode_fixture import raw_save
from PIL import Image,ImageStat
import json,mimetypes,os,shutil
root=Path(os.environ.get('DAWN_VISUAL_DIST',Path(__file__).resolve().parents[1]/'dist-next'))
shots=Path(os.environ.get('DAWN_VISUAL_SHOTS','/tmp/dawn-next-visual'));shots.mkdir(parents=True,exist_ok=True)
quality=os.environ.get('DAWN_VISUAL_QUALITY','high')
expect_turf=os.environ.get('DAWN_VISUAL_TURF','1')=='1'
with sync_playwright() as a:
 b=a.chromium.launch(executable_path=os.environ.get('DAWN_CHROMIUM',shutil.which('chromium')),args=['--enable-unsafe-webgpu','--enable-unsafe-swiftshader'])
 p=b.new_page(offline=True,viewport={'width':1280,'height':880});p.set_default_timeout(100000)
 errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.on('console',lambda m:errors.append(m.text[:2500]) if m.type=='error' or 'Unable to compile effect' in m.text else None)
 def serve(r):
  path=urlparse(r.request.url).path.lstrip('/') or 'index.html';f=root/path
  if not f.is_file():return r.fulfill(status=404,body='not found: '+path)
  r.fulfill(path=f,content_type=mimetypes.guess_type(str(f))[0] or 'application/octet-stream')
 p.route('http://localhost/**',serve)
 p.add_init_script('''localStorage.setItem("ds.shadows","true");localStorage.setItem("ds.quality",'''+json.dumps(quality)+''');localStorage.setItem("ds.grain","false");
 if(sessionStorage.fixture){const s=JSON.parse(sessionStorage.fixture);s.savedRevision=Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1;localStorage.setItem("ds.save.2",JSON.stringify(s));sessionStorage.removeItem("fixture");}
 window.visualProof={turf:0,water:0,earth:0,plant:0,blocks:0,domain:0};
 const q=WebGL2RenderingContext.prototype,ss=q.shaderSource,lp=q.linkProgram,up=q.useProgram;
 const source=new WeakMap(),programs=new WeakMap(),active=new WeakMap();
 q.shaderSource=function(sh,s){source.set(sh,s);return ss.call(this,sh,s)};
 q.linkProgram=function(pr){const s=(this.getAttachedShaders(pr)||[]).map(sh=>source.get(sh)||"").join("\\n");const r=lp.call(this,pr);if(this.getProgramParameter(pr,this.LINK_STATUS)){
 const t=s.match(/DAWN_SURFACE_(earth|plant|blocks)/);programs.set(pr,{kind:t?.[1],turf:s.includes('DAWN_ORGANIC_TURF'),water:s.includes('DAWN_WATER_DERIVATIVES'),domain:s.includes('DAWN_APERIODIC_SURFACES')});}return r;};
 q.useProgram=function(pr){active.set(this,programs.get(pr));return up.call(this,pr)};
 for(const name of ["drawElements","drawArrays","drawElementsInstanced","drawArraysInstanced"]){const f=q[name];if(!f)continue;q[name]=function(...args){const k=active.get(this);if(k){if(k.kind)visualProof[k.kind]++;if(k.turf)visualProof.turf++;if(k.water)visualProof.water++;if(k.domain)visualProof.domain++;}return f.apply(this,args);};}
 ''')
 p.goto('http://localhost/?renderer=webgl');p.fill('.seed input','dawn');p.click('#start');p.wait_for_selector('#hud');template=raw_save(p)
 results={}
 for name,x,z,hour,zoom,legacy in [('field',-2064,-336,12.7,-680,True),('forest',-870,-1084,15.2,-230,True),('city',-216.,-116.25,17.4,0,False),('city-civic',51,-2,15.2,0,False),('river',-889,-995,18.05,-160,True)]:
  if os.environ.get("DAWN_VISUAL_ONLY") and name not in os.environ["DAWN_VISUAL_ONLY"].split(","):continue
  s=deepcopy(template)
  if legacy:s.pop('episode',None)
  s['player'].update(x=x,z=z,hp=100,car=-1,invincible=100)
  s.update(elapsed=9,dayTime=hour,weatherTime=999,weatherIndex=0,front=0,groundWetness=0,floor=1,lift=0,people=[],zombies=[],fires=[])
  p.evaluate('s=>sessionStorage.fixture=JSON.stringify(s)',s);p.reload();p.click('#start');p.wait_for_selector('#hud')
  p.wait_for_function("document.querySelector('#game')?.dataset.rendererStatus==='webgl' && visualProof.earth>0 && visualProof.blocks>0",timeout=90000)
  if zoom:p.locator('#game').dispatch_event('wheel',{'deltaY':zoom})
  p.wait_for_timeout(1200)
  status=p.locator('#game').evaluate('(g)=>({w:g.width,h:g.height,renderer:g.dataset.renderer,chosen:g.dataset.backendSelection})')
  proof=p.evaluate('visualProof');assert status['renderer']=='webgl' and proof['earth']>0 and proof['blocks']>0,(status,proof)
  if expect_turf:assert proof['turf']>0,proof
  if os.environ.get('DAWN_VISUAL_EXPECT_DOMAIN')=='1':assert proof['domain']>0,proof
  if name=='river':assert proof['water']>0,proof
  path=shots/(name+'.png');p.screenshot(path=path)
  img=Image.open(path).convert('RGB');assert max(ImageStat.Stat(img.crop((200,160,1080,730))).stddev)>9
  results[name]={'status':status,'proof':proof};print('PASS',name,results[name],flush=True)
 assert not errors,errors
 (shots/'results.json').write_text(json.dumps(results,indent=2));b.close()
