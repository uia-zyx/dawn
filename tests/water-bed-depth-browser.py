"""Native WebGL shoreline water depth after actual G ground deformation."""
import json,mimetypes,os,shutil
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
root=Path(os.environ['DAWN_DIST']);quality=os.environ.get('DAWN_QUALITY','high');scene='shore-water-depth';x,z,hour=-900.5,-973.5,12.5
fixture={'version':2,'layout':4,'seed':'dawn','player':{'x':x,'z':z,'angle':-1.5707963267948966,'hp':100,'step':0,'stamina':100,'meds':2,'car':-1,'invincible':60}, 'cars':[],'choices':[],'ending':'','weapons':[[12,None],[30,150],[6,42],[5,35],[1,24],[1,16]],'currentWeapon':0,'elapsed':9,'dayTime':hour,'kills':0,'wave':0,'waveTime':0,'weatherIndex':0,'weatherTime':999,'generated':[],'destroyed':[],'collected':[],'people':[],'zombies':[],'drops':[],'supplies':{'water':4,'food':4,'wood':10,'parts':3,'bandages':2,'fuel':1,'molotov':2},'groundWetness':0,'spawnTime':100,'fires':[]}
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
 p.add_init_script(r"""window.waterCutProof={capture:false,vertices:{},draws:0};const q=WebGL2RenderingContext.prototype,ss=q.shaderSource,lp=q.linkProgram,up=q.useProgram;
 const source=new WeakMap(),programs=new WeakMap(),active=new WeakMap();q.shaderSource=function(sh,s){source.set(sh,s);return ss.call(this,sh,s)};
 q.linkProgram=function(pr){const s=(this.getAttachedShaders(pr)||[]).map(sh=>source.get(sh)||"").join("\n");const r=lp.call(this,pr);if(this.getProgramParameter(pr,this.LINK_STATUS)&&s.includes("DAWN_WATER_TRANSMISSION"))programs.set(pr,true);return r;};
 q.useProgram=function(pr){active.set(this,programs.get(pr)?pr:null);return up.call(this,pr);};
 function attr(gl,pr,name,count){const i=gl.getAttribLocation(pr,name);if(i<0)return null;const buffer=gl.getVertexAttrib(i,gl.VERTEX_ATTRIB_ARRAY_BUFFER_BINDING);if(!buffer)return null;
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);const data=new Float32Array(gl.getBufferParameter(gl.ARRAY_BUFFER,gl.BUFFER_SIZE)/4);gl.getBufferSubData(gl.ARRAY_BUFFER,0,data);
  return {data,stride:gl.getVertexAttrib(i,gl.VERTEX_ATTRIB_ARRAY_STRIDE)/4||count,offset:gl.getVertexAttribOffset(i,gl.VERTEX_ATTRIB_ARRAY_POINTER)/4};}
 for(const name of ["drawElements","drawArrays","drawElementsInstanced","drawArraysInstanced"]){const f=q[name];if(!f)continue;q[name]=function(...args){
  const pr=active.get(this);if(pr&&waterCutProof.capture){const old=this.getParameter(this.ARRAY_BUFFER_BINDING);try{const p=attr(this,pr,"position",3),uv=attr(this,pr,"uv",2);
   if(p&&uv){waterCutProof.draws++;for(let i=0;i*p.stride+p.offset+2<p.data.length;i++){const j=i*p.stride+p.offset,k=i*uv.stride+uv.offset,x=p.data[j],z=p.data[j+2];
    if(x>=-904&&x<=-902&&z>=-975&&z<=-973)waterCutProof.vertices[x+","+z]=uv.data[k];}}
  }finally{this.bindBuffer(this.ARRAY_BUFFER,old);}}
  return f.apply(this,args);};}
 """)
 p.goto('http://localhost/next/?renderer=webgl',wait_until='domcontentloaded');p.get_by_text('ПРОДОЛЖИТЬ',exact=True).click();p.wait_for_selector('#hud');print('HUD',p.locator('#worldInfo').text_content(),flush=True)
 p.wait_for_function("document.querySelector('#game').dataset.rendererStatus==='webgl'",polling=500)
 def capture():
  p.evaluate("window.waterCutProof={capture:true,vertices:{},draws:0}")
  p.wait_for_function("Object.keys(waterCutProof.vertices).length===9",polling=500)
  return p.evaluate("waterCutProof.capture=false;waterCutProof")
 initial=capture();print('INITIAL',initial,flush=True)
 p.mouse.move(300,290);p.wait_for_timeout(300)
 p.screenshot(path=os.environ['DAWN_SHOT'].replace('.png','-pre.png'))
 p.keyboard.press('g')
 p.get_by_text('Грунт разрушен',exact=True).wait_for(timeout=60000)
 p.wait_for_timeout(500)
 after=capture();print('AFTER',after,flush=True)
 p.screenshot(path=os.environ['DAWN_SHOT'])
 p.keyboard.press('Escape');p.wait_for_timeout(200)
 saved=p.evaluate("JSON.parse(localStorage.getItem('ds.save.2'))");cuts=dict(saved['cuts']);print('CUTS',cuts,flush=True)
 assert all(cuts.get(k)==.6 for k in initial['vertices']),cuts
 expected=.6 if os.environ.get('DAWN_EXPECT_REFRESH','1')=='1' else 0
 assert all(abs(after['vertices'][k]-v-expected)<1e-6 for k,v in initial['vertices'].items()),(initial,after)
 print('PASS',scene,quality,'errors',errors,flush=True);assert not errors
 Path(os.environ['DAWN_SHOT'].replace('.png','.json')).write_text(json.dumps({'initial':initial,'after':after,'cuts':cuts},indent=2))
 b.close()
