"""Capture actual gameplay frames under matched camera, seed and weather.
Can use either the old single-file build or the hosted Dawn Next build.
WebGPU is not forced through software emulation."""
from copy import deepcopy
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
from episode_fixture import raw_save
from PIL import Image
import json,mimetypes,os,shutil
root=Path(os.environ.get('DAWN_VISUAL_DIST',Path(__file__).resolve().parents[1]/'dist-next'))
shots=Path(os.environ.get('DAWN_VISUAL_SHOTS','/tmp/dawn-light5-shots'));shots.mkdir(parents=True,exist_ok=True)
quality=os.environ.get('DAWN_VISUAL_QUALITY','high')
with sync_playwright() as a:
 b=a.chromium.launch(executable_path=os.environ.get('DAWN_CHROMIUM',shutil.which('chromium')),args=['--enable-unsafe-webgpu','--enable-unsafe-swiftshader'])
 p=b.new_page(offline=True,viewport={'width':1280,'height':880});p.set_default_timeout(45000)
 errors=[];p.on('pageerror',lambda e:(errors.append(str(e)),print('PAGE',e,flush=True)));p.on('console',lambda m:(errors.append(m.text[:2500]),print('CONSOLE',m.text[:1500],flush=True)) if m.type=='error' or 'Unable to compile effect' in m.text else None)
 def serve(r):
  path=urlparse(r.request.url).path.lstrip('/') or 'index.html';f=root/path
  if not f.is_file():return r.fulfill(status=404,body='not found: '+path)
  r.fulfill(path=f,content_type=mimetypes.guess_type(str(f))[0] or 'application/octet-stream')
 p.route('http://localhost/**',serve)
 p.add_init_script('''localStorage.setItem("ds.shadows","true");localStorage.setItem("ds.quality",'''+json.dumps(quality)+''');localStorage.setItem("ds.grain","false");
 if(sessionStorage.fixture){const s=JSON.parse(sessionStorage.fixture);s.savedRevision=Math.max(Date.now()+1000,JSON.parse(localStorage.getItem("ds.save.2")||"{}").savedRevision||0)+1;localStorage.setItem("ds.save.2",JSON.stringify(s));sessionStorage.removeItem("fixture");}
 window.visualProof={turf:0,water:0,earth:0,plant:0,blocks:0,sunAlphaDepth:0,spotAlphaDepth:0,nativeSSS:0};window.hidePlants=false;
 const q=WebGL2RenderingContext.prototype,ss=q.shaderSource,lp=q.linkProgram,up=q.useProgram;
 const source=new WeakMap(),programs=new WeakMap(),active=new WeakMap();
 q.shaderSource=function(sh,s){source.set(sh,s);return ss.call(this,sh,s)};
 q.linkProgram=function(pr){const s=(this.getAttachedShaders(pr)||[]).map(sh=>source.get(sh)||"").join("\\n");const r=lp.call(this,pr);if(this.getProgramParameter(pr,this.LINK_STATUS)){
 const t=s.match(/DAWN_SURFACE_(earth|plant|blocks)/);programs.set(pr,{kind:t?.[1],turf:s.includes('DAWN_ORGANIC_TURF'),water:s.includes('DAWN_WATER_DERIVATIVES'),sunDepth:/#define SM_LIGHTTYPE_DIRECTIONALLIGHT\\b/.test(s)&&/#define ALPHATEXTURE\\b/.test(s),spotDepth:/#define SM_LIGHTTYPE_SPOTLIGHT\\b/.test(s)&&/#define ALPHATEXTURE\\b/.test(s),nativeSSS:t?.[1]==='plant'&&/#define SS_TRANSLUCENCY\\b/.test(s)&&!/#define SS_USE_GLTF_TEXTURES\\b/.test(s)});}return r;};
 q.useProgram=function(pr){active.set(this,programs.get(pr));return up.call(this,pr)};
 for(const name of ["drawElements","drawArrays","drawElementsInstanced","drawArraysInstanced"]){const f=q[name];if(!f)continue;q[name]=function(...args){const k=active.get(this);if(k){if(k.kind==='plant'&&window.hidePlants)return;if(k.kind)visualProof[k.kind]++;if(k.turf)visualProof.turf++;if(k.water)visualProof.water++;if(k.sunDepth)visualProof.sunAlphaDepth++;if(k.spotDepth)visualProof.spotAlphaDepth++;if(k.nativeSSS)visualProof.nativeSSS++;}return f.apply(this,args);};}
 ''')
 p.goto('http://localhost/?renderer=webgl');p.fill('.seed input','dawn');p.click('#start');p.wait_for_selector('#hud');template=raw_save(p)

 def load(s):
  p.evaluate('s=>sessionStorage.fixture=JSON.stringify(s)',s);p.reload();p.click('#start');p.wait_for_selector('#hud')
  p.wait_for_function("document.querySelector('#game')?.dataset.rendererStatus==='webgl' && visualProof.earth>0 && visualProof.blocks>0 && visualProof.plant>0",timeout=90000)
  p.wait_for_timeout(1200)
 def fixture(x,z,hour):
  s=deepcopy(template);s.pop('episode',None)
  s['player'].update(x=x,z=z,hp=100,car=-1,invincible=100)
  s.update(elapsed=9,dayTime=hour,weatherTime=999,weatherIndex=0,front=0,groundWetness=0,floor=1,lift=0,people=[],zombies=[],fires=[],flashlight=False)
  return s

 x,z=map(float,os.getenv('DAWN_GRASS_LOCATION','-670,-1126').split(','))
 load(fixture(x,z,.1))
 p.locator('#game').dispatch_event('wheel',{'deltaY':-230})
 p.mouse.move(1020,440);p.wait_for_timeout(800)
 p.screenshot(path=shots/'grass-off.png')
 p.evaluate('window.hidePlants=true');p.wait_for_timeout(700)
 p.screenshot(path=shots/'grass-hidden.png')
 p.evaluate('window.hidePlants=false');p.keyboard.press('u')
 p.wait_for_function("document.querySelector('#message')?.textContent.includes('ФОНАРЬ ВКЛЮЧЁН')")
 p.wait_for_timeout(1100);p.screenshot(path=shots/'grass-on.png')
 p.evaluate('window.hidePlants=true');p.wait_for_timeout(700)
 p.screenshot(path=shots/'grass-on-hidden.png')
 def stats(directory=shots):
  images=[Image.open(directory/n).convert('RGB') for n in ('grass-off.png','grass-hidden.png','grass-on.png','grass-on-hidden.png')]
  roi=(700,300,1080,620)
  off,hidden,on,onhidden=[list(i.crop(roi).getdata()) for i in images]
  luminance=lambda pix: .2126*pix[0]+.7152*pix[1]+.0722*pix[2]
  # Use actual plant draw difference as mask; compare on-vs-off in visible vegetation.
  d={i:(luminance(c)-luminance(a),luminance(e)-luminance(b)) for i,(a,b,c,e) in enumerate(zip(off,hidden,on,onhidden)) if max(max(abs(x-y) for x,y in zip(a,b)),max(abs(x-y) for x,y in zip(c,e)))>=8}
  print("plant pixels",len(d),"luma gain plant",sum(x for x,y in d.values())/max(1,len(d)),"luma gain ground",sum(y for x,y in d.values())/max(1,len(d)),flush=True)
  return d
 d=stats();assert len(d)>600
 # Require a measurable response on real, visible vegetation, not just soil under it.
 assert sum(x for x,y in d.values())/len(d)>3, 'vegetation not responding to spot light'
 if os.getenv('DAWN_GRASS_COMPARE'):
  old=stats(Path(os.environ['DAWN_GRASS_COMPARE']))
  common=d.keys()&old.keys()
  assert len(common)>500, len(common)
  before=sum(old[i][0] for i in common)/len(common)
  after=sum(d[i][0] for i in common)/len(common)
  print('Matched plant pixels',len(common),'before',before,'after',after,'ratio',after/max(.001,before),flush=True)
 expect_modern=os.getenv('DAWN_EXPECT_VEGETATION','1')=='1'
 p.evaluate('window.hidePlants=false')
 proof=p.evaluate('visualProof')
 if expect_modern:
  assert proof['nativeSSS']>0,proof
  if quality=='high':assert proof['spotAlphaDepth']>0,proof
  else:assert proof['spotAlphaDepth']==0,proof
 print('PASS night vegetation',proof,flush=True)
 if expect_modern and quality=='high':
  load(fixture(-870,-1084,18.1))
  p.locator('#game').dispatch_event('wheel',{'deltaY':-230})
  p.wait_for_function('visualProof.sunAlphaDepth>0 && visualProof.nativeSSS>0')
  p.wait_for_timeout(500);p.screenshot(path=shots/'backlit-forest.png')
  print('PASS sun alpha-tested caster',p.evaluate('visualProof'),flush=True)
 assert not errors,errors
 b.close()
