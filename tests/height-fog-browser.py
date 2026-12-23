"""Native WebGL game: morning / noon / evening at the same actual lake.
Proves the integrated height fog runs in both world PBR and water shaders.
This is not a hardware performance benchmark."""
from copy import deepcopy
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
from episode_fixture import raw_save
from PIL import Image,ImageStat
import json,mimetypes,os,shutil
root=Path(os.environ.get('DAWN_VISUAL_DIST',Path(__file__).resolve().parents[1]/'dist-next'))
shots=Path(os.environ.get('DAWN_VISUAL_SHOTS','/tmp/dawn9-fog-shots'));shots.mkdir(parents=True,exist_ok=True)
quality=os.environ.get('DAWN_VISUAL_QUALITY','medium')
expect_turf=os.environ.get('DAWN_VISUAL_TURF','1')=='1'
with sync_playwright() as a:
 b=a.chromium.launch(executable_path=os.environ.get('DAWN_CHROMIUM',shutil.which('chromium')),args=['--enable-unsafe-webgpu','--enable-unsafe-swiftshader'])
 p=b.new_page(offline=True,viewport={'width':1280,'height':880});p.set_default_timeout(100000)
 errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.on('console',lambda m:(errors.append(m.text[:2500]),print(m.text[:1500],flush=True)) if m.type=='error' or 'Unable to compile effect' in m.text else None)
 def serve(r):
  path=urlparse(r.request.url).path.lstrip('/') or 'index.html';f=root/path
  if not f.is_file():return r.fulfill(status=404,body='not found: '+path)
  r.fulfill(path=f,content_type=mimetypes.guess_type(str(f))[0] or 'application/octet-stream')
 p.route('http://localhost/**',serve)
 p.add_init_script('''localStorage.setItem("ds.shadows","true");localStorage.setItem("ds.quality",'''+json.dumps(quality)+''');localStorage.setItem("ds.grain","false");
 if(sessionStorage.fixture){const s=JSON.parse(sessionStorage.fixture);s.savedRevision=Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1;localStorage.setItem("ds.save.2",JSON.stringify(s));sessionStorage.removeItem("fixture");}
 window.visualProof={turf:0,water:0,earth:0,plant:0,blocks:0,mistWorld:0,mistWater:0};
 const q=WebGL2RenderingContext.prototype,ss=q.shaderSource,lp=q.linkProgram,up=q.useProgram;
 const source=new WeakMap(),programs=new WeakMap(),active=new WeakMap();
 q.shaderSource=function(sh,s){source.set(sh,s);return ss.call(this,sh,s)};
 q.linkProgram=function(pr){const s=(this.getAttachedShaders(pr)||[]).map(sh=>source.get(sh)||"").join("\\n");const r=lp.call(this,pr);if(this.getProgramParameter(pr,this.LINK_STATUS)){
 const t=s.match(/DAWN_SURFACE_(earth|plant|blocks)/);programs.set(pr,{kind:t?.[1],turf:s.includes('DAWN_ORGANIC_TURF'),water:s.includes('DAWN_WATER_DERIVATIVES'),mistWorld:s.includes('DAWN_HEIGHT_INTEGRAL_FOG')&&s.includes('dawnLocalClear=dawnFogClear'),mistWater:s.includes('DAWN_HEIGHT_INTEGRAL_FOG')&&s.includes('float mist=dawnFogClear')});}return r;};
 q.useProgram=function(pr){active.set(this,programs.get(pr));return up.call(this,pr)};
 for(const name of ["drawElements","drawArrays","drawElementsInstanced","drawArraysInstanced"]){const f=q[name];if(!f)continue;q[name]=function(...args){const k=active.get(this);if(k){if(k.kind)visualProof[k.kind]++;if(k.turf)visualProof.turf++;if(k.water)visualProof.water++;if(k.mistWorld)visualProof.mistWorld++;if(k.mistWater)visualProof.mistWater++;}return f.apply(this,args);};}
 ''')
 p.goto('http://localhost/?renderer=webgl');p.fill('.seed input','dawn');p.click('#start');p.wait_for_selector('#hud');template=raw_save(p)
 results={}
 for name,hour in [('coastal-morning',6.75),('coastal-noon',12),('coastal-evening',18.45)]:
  x,z,zoom,legacy=-889,-995,-160,True
  if os.environ.get("DAWN_VISUAL_ONLY") and name not in os.environ["DAWN_VISUAL_ONLY"].split(","):continue
  s=deepcopy(template)
  if legacy:s.pop('episode',None)
  s['player'].update(x=x,z=z,hp=100,car=-1,invincible=100)
  s.update(elapsed=9,dayTime=hour,weatherTime=999,weatherIndex=0,front=0,groundWetness=0,floor=1,lift=0,people=[],zombies=[],fires=[])
  p.evaluate('s=>sessionStorage.fixture=JSON.stringify(s)',s);p.reload();p.click('#start');p.wait_for_selector('#hud')
  p.wait_for_function("document.querySelector('#game')?.dataset.rendererStatus==='webgl' && visualProof.earth>0 && visualProof.blocks>0 && visualProof.mistWorld>0 && visualProof.mistWater>0",timeout=90000)
  if zoom:p.locator('#game').dispatch_event('wheel',{'deltaY':zoom})
  p.wait_for_timeout(1200)
  status=p.locator('#game').evaluate('(g)=>({w:g.width,h:g.height,renderer:g.dataset.renderer,chosen:g.dataset.backendSelection})')
  proof=p.evaluate('visualProof');assert status['renderer']=='webgl' and proof['earth']>0 and proof['blocks']>0,(status,proof)
  if expect_turf:assert proof['turf']>0,proof
  assert proof['water']>0 and proof['mistWorld']>0 and proof['mistWater']>0,proof
  path=shots/(name+'.png');p.screenshot(path=path)
  img=Image.open(path).convert('RGB');assert max(ImageStat.Stat(img.crop((200,160,1080,730))).stddev)>9
  results[name]={'status':status,'proof':proof};print('PASS',name,results[name],flush=True)
 assert not errors,errors
 (shots/'results.json').write_text(json.dumps(results,indent=2));b.close()
