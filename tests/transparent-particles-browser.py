"""Actual Next WebGL production graphics: partial indexed transparent draws.
The old code emitted particles but Babylon crashed during transparent sorting;
merely counting emitted particles is not sufficient. Run after build:next.
"""
from pathlib import Path
from urllib.parse import urlparse
import os,mimetypes,shutil
from playwright.sync_api import sync_playwright
from episode_fixture import raw_save
root=Path(os.environ.get('DAWN_EFFECT_DIST',Path(__file__).resolve().parents[1]/'dist-next')).resolve()
with sync_playwright() as a:
 b=a.chromium.launch(executable_path=os.environ.get('DAWN_CHROMIUM') or (None if Path(a.chromium.executable_path).exists() else shutil.which('chromium')),args=['--enable-unsafe-swiftshader','--no-sandbox'])
 p=b.new_page(offline=True,viewport={'width':960,'height':650});p.set_default_timeout(120000)
 errors=[];p.on('pageerror',lambda e: errors.append(str(e)))
 p.on('console',lambda m:errors.append(m.text[:2500]) if m.type=='error' or 'Dawn: retrying WebGL frame' in m.text or 'boundingSphere' in m.text or 'Unable to compile effect' in m.text else None)
 def serve(r):
  path=urlparse(r.request.url).path.removeprefix('/next/').lstrip('/') or 'index.html';f=root/path
  if not f.is_file():return r.fulfill(status=404,body='not found: '+path)
  r.fulfill(path=f,content_type=mimetypes.guess_type(str(f))[0] or 'application/octet-stream')
 p.route('http://localhost/next/**',serve)
 p.add_init_script('''localStorage.setItem('ds.shadows','false');localStorage.setItem('ds.quality','low');localStorage.setItem('ds.walkDirection','world');localStorage.setItem('ds.grain','false');
 if(sessionStorage.fixture){const s=JSON.parse(sessionStorage.fixture);s.savedRevision=Math.max(Date.now()+1000,JSON.parse(localStorage.getItem('ds.save.2')||'{}').savedRevision||0)+1;localStorage.setItem('ds.save.2',JSON.stringify(s));sessionStorage.removeItem('fixture');}
 window.particleProof={draws:0,counts:[],peak:0,off:0};
 for(const T of [WebGLRenderingContext,WebGL2RenderingContext]){
  const q=T.prototype,alloc=q.bufferData,draw=q.drawElements,particleBuffers=new WeakSet();
  q.bufferData=function(target,data,...args){
   if(target===this.ELEMENT_ARRAY_BUFFER&&ArrayBuffer.isView(data)&&data.length===192*6&&data[0]===0&&data[1]===1&&data[2]===2&&data[3]===0&&data[4]===2&&data[5]===3&&data[1151]===767){
    const buffer=this.getParameter(this.ELEMENT_ARRAY_BUFFER_BINDING);if(buffer)particleBuffers.add(buffer);
   }
   return alloc.call(this,target,data,...args);
  };
  q.drawElements=function(mode,count,...args){
   const live=Number(document.querySelector('#game')?.dataset.effectSprites||0);
   if(live>0&&count===live*6&&particleBuffers.has(this.getParameter(this.ELEMENT_ARRAY_BUFFER_BINDING))){particleProof.draws++;particleProof.peak=Math.max(live,particleProof.peak);if(!particleProof.counts.includes(live))particleProof.counts.push(live);}
   return draw.call(this,mode,count,...args);
  };
 }
 ''')
 p.goto('http://localhost/next/?renderer=webgl');p.fill('.seed input','dawn');p.click('#start');p.wait_for_selector('#hud')
 print('initial HUD',flush=True)
 s=raw_save(p);s.pop('episode',None);stop=s['waypoints'][0]
 s['player'].update(x=stop['x'],z=stop['z']+11,car=-1,hp=100,invincible=100,stamina=100)
 s.update(cars=[],people=[],zombies=[],floor=1,lift=0,dayTime=14,weatherIndex=0,weatherTime=999)
 p.evaluate('s=>sessionStorage.fixture=JSON.stringify(s)',s);p.reload();p.click('#start');p.wait_for_selector('#hud')
 p.wait_for_function("document.querySelector('#game').dataset.rendererStatus==='webgl'")
 print('native WebGL ready',flush=True)
 p.keyboard.down('s')
 try:p.wait_for_function('particleProof.draws>0')
 finally:p.keyboard.up('s')
 first=p.evaluate('particleProof.draws');print('actual movement draw',p.evaluate('particleProof'),flush=True)
 p.wait_for_function("Number(document.querySelector('#game').dataset.effectSprites||0)===0")
 print('returned to zero live quads',flush=True)
 p.mouse.move(800,350);p.keyboard.press('g')
 p.wait_for_function('n=>particleProof.draws>n',arg=first)
 proof=p.evaluate('particleProof');print('actual action draw',proof,flush=True)
 assert proof['peak']>0 and all(0<n<192 for n in proof['counts']),proof
 assert p.locator('#game').get_attribute('data-renderer')=='webgl'
 assert p.locator('#game').get_attribute('data-renderer-status')=='webgl'
 assert p.locator('#renderer-status').evaluate('(el)=>el.hidden')
 assert not errors,errors
 if os.environ.get('DAWN_EFFECT_SHOT'):p.screenshot(path=os.environ['DAWN_EFFECT_SHOT'])
 print('PASS native WebGL partial draw, zero, reappearance; no renderer recovery',flush=True)
 b.close()
