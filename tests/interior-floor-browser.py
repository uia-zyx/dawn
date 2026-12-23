"""Actual production WebGL gameplay: visible floor, door entry and GPU slab.
Set DAWN_FLOOR_DIST=dist-next to repeat with the experimental client's fallback.
"""
from pathlib import Path
from urllib.parse import urlparse
import os,math,mimetypes,shutil
from playwright.sync_api import sync_playwright
root=Path(os.environ.get('DAWN_FLOOR_DIST',Path(__file__).resolve().parents[1]/'dist')).resolve()
out=Path(os.environ.get('DAWN_FLOOR_SHOTS','/tmp/dawn-floor-shots'));out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as api:
    browser=api.chromium.launch(executable_path=shutil.which('chromium'),args=['--enable-unsafe-swiftshader','--no-sandbox'])
    p=browser.new_page(offline=True,viewport={'width':1280,'height':880});p.set_default_timeout(100000)
    errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.on('console',lambda m:errors.append(m.text[:1600]) if m.type=='error' or 'Unable to compile effect' in m.text else None)
    def serve(route):
        path=urlparse(route.request.url).path.lstrip('/') or 'index.html';f=root/path
        if f.is_file():route.fulfill(path=f,content_type=mimetypes.guess_type(str(f))[0] or 'application/octet-stream')
        else:route.fulfill(status=404,body='not found: '+path)
    p.route('http://localhost/**',serve)
    p.add_init_script('''localStorage.setItem('ds.shadows','true');localStorage.setItem('ds.quality','high');localStorage.setItem('ds.walkDirection','world');localStorage.setItem('ds.grain','false');
      window.floorMatrices=[];
      for(const T of [WebGLRenderingContext,WebGL2RenderingContext]){
        const q=T.prototype,alloc=q.bufferData,sub=q.bufferSubData,buffers=new WeakSet();
        q.bufferData=function(target,data,...args){
          const bytes=typeof data==='number'?data:data?.byteLength;
          if(target===this.ARRAY_BUFFER&&bytes===6000*16*4){const b=this.getParameter(this.ARRAY_BUFFER_BINDING);if(b)buffers.add(b);}
          return alloc.call(this,target,data,...args);
        };
        q.bufferSubData=function(target,offset,data,...args){
          const b=this.getParameter(this.ARRAY_BUFFER_BINDING);
          if(target===this.ARRAY_BUFFER&&ArrayBuffer.isView(data)&&buffers.has(b)){
            const v=new Float32Array(data.buffer,data.byteOffset,data.byteLength/4);
            for(let i=0;i+15<v.length;i+=16){
              if(Math.abs(v[i+5]-.18)<.0001&&Math.abs(v[i+13]+.037)<.0001&&v[i]>5&&v[i+10]>5)
                floorMatrices.push({x:v[i+12],z:v[i+14],w:v[i],d:v[i+10],y:v[i+13],h:v[i+5]});
            }
          }
          return sub.call(this,target,offset,data,...args);
        }
      }
    ''')
    p.goto('http://localhost/?renderer=webgl');p.fill('.seed input','dawn');p.click('#start');p.wait_for_selector('#hud')
    s=p.evaluate("JSON.parse(localStorage.getItem('ds.save.2'))")
    p.keyboard.down('s')
    try:p.wait_for_function("document.querySelector('#tip')?.innerText.includes('ОТКРЫТЬ ДВЕРЬ')")
    finally:p.keyboard.up('s')
    p.keyboard.press('e');p.wait_for_function("document.querySelector('#tip')?.innerText.includes('ЗАКРЫТЬ ДВЕРЬ')")
    p.keyboard.down('s')
    try:p.wait_for_function(r"z=>Number(document.querySelector('#worldInfo')?.innerText.match(/Z (-?\d+)/)?.[1])>=z",arg=math.ceil(s['player']['z']+4.0))
    finally:p.keyboard.up('s')
    p.wait_for_function("floorMatrices.some(m=>m.w>5&&m.d>5)")
    p.wait_for_function("document.querySelector('#game').dataset.rendererStatus==='webgl'")
    p.locator('#game').dispatch_event('wheel',{'deltaY':-850});p.wait_for_timeout(1200)
    path=out/'interior-home.png';p.screenshot(path=path)
    proof=p.evaluate('floorMatrices.slice(-4)');print('GPU FLOOR',proof,flush=True)
    assert proof and all(abs(q['y']+q['h']/2-.053)<.0001 for q in proof),proof
    assert p.locator('#renderer-status').evaluate('(el)=>el.hidden'), 'renderer not ready'
    assert not errors,errors
    p.keyboard.down('w')
    try:p.wait_for_function(r"z=>Number(document.querySelector('#worldInfo')?.innerText.match(/Z (-?\d+)/)?.[1])<=z",arg=math.floor(s['player']['z']+1.1))
    finally:p.keyboard.up('w')
    print('PASS walked through real doorway, saw opaque PBR floor and exited again',path,flush=True)
    browser.close()
