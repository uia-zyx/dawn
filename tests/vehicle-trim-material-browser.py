"""Native WebGL actual car trim and mirror material buffer, fixed wet daylight view."""
import json,mimetypes,os,shutil
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
root=Path(os.environ['DAWN_DIST']);quality=os.environ.get('DAWN_QUALITY','high');scene='vehicle-trim';x,z,hour=-143,-79.1,13.2
fixture={'version':2,'layout':4,'seed':'dawn','player':{'x':x,'z':z,'angle':0,'hp':100,'step':0,'stamina':100,'meds':2,'car':-1,'invincible':60}, 'cars':[],'choices':[],'ending':'','weapons':[[12,None],[30,150],[6,42],[5,35],[1,24],[1,16]],'currentWeapon':0,'elapsed':9,'dayTime':hour,'kills':0,'wave':0,'waveTime':0,'weatherIndex':0,'weatherTime':999,'generated':[],'destroyed':[],'collected':[],'people':[],'zombies':[],'drops':[],'supplies':{'water':4,'food':4,'wood':10,'parts':3,'bandages':2,'fuel':1,'molotov':2},'groundWetness':1,'spawnTime':100,'fires':[]}
fixture['cars']=[{'x':-143,'z':-76,'angle':1.5707963267948966,'hp':160,'maxHp':160,'color':0x346d80,'speed':0,'vx':0,'vz':0,'hitCD':0,'fuel':70,'style':'sedan'}]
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
 p.add_init_script(r"""window.trimProof={capture:false,rows:[]};const q=WebGL2RenderingContext.prototype,ss=q.shaderSource,lp=q.linkProgram,up=q.useProgram;
 const source=new WeakMap(),programs=new WeakMap(),active=new WeakMap();q.shaderSource=function(sh,s){source.set(sh,s);return ss.call(this,sh,s)};
 q.linkProgram=function(pr){const s=(this.getAttachedShaders(pr)||[]).map(sh=>source.get(sh)||"").join("\n");const r=lp.call(this,pr);if(this.getProgramParameter(pr,this.LINK_STATUS)&&s.includes("DAWN_PBR_INSTANCE"))programs.set(pr,true);return r;};
 q.useProgram=function(pr){active.set(this,programs.get(pr)?pr:null);return up.call(this,pr);};
 function attr(gl,pr,name,count,n){const i=gl.getAttribLocation(pr,name);if(i<0)return null;const buffer=gl.getVertexAttrib(i,gl.VERTEX_ATTRIB_ARRAY_BUFFER_BINDING);if(!buffer)return null;
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);const stride=gl.getVertexAttrib(i,gl.VERTEX_ATTRIB_ARRAY_STRIDE)/4||count,offset=gl.getVertexAttribOffset(i,gl.VERTEX_ATTRIB_ARRAY_POINTER)/4;
  const data=new Float32Array(Math.min(gl.getBufferParameter(gl.ARRAY_BUFFER,gl.BUFFER_SIZE)/4,(n-1)*stride+offset+count));gl.getBufferSubData(gl.ARRAY_BUFFER,0,data);
  return {data,stride,offset};}
 const f=q.drawElementsInstanced;q.drawElementsInstanced=function(...args){
  const pr=active.get(this);if(pr&&trimProof.capture&&args[4]>0){const old=this.getParameter(this.ARRAY_BUFFER_BINDING);try{const n=args[4],p=attr(this,pr,"world3",4,n),co=attr(this,pr,"instanceColor",4,n),m=attr(this,pr,"dawnPbr",4,n);
   if(p&&co&&m){const rows=[];for(let i=0;i<n;i++){const j=i*p.stride+p.offset,k=i*co.stride+co.offset,l=i*m.stride+m.offset,x=p.data[j],z=p.data[j+2];
    if(Math.abs(x+143)>3||Math.abs(z+76)>3)continue;
    const c=(Math.round(co.data[k]*255)<<16)|(Math.round(co.data[k+1]*255)<<8)|Math.round(co.data[k+2]*255);
    if(c===0x202c2e||c===0x202525||(c===0x9b9d91&&p.data[j+1]>1.14&&Math.abs(x+142.394)<.05))rows.push({x,y:p.data[j+1],z,c,pbr:Array.from(m.data.slice(l,l+4))});}
    if(rows.some(r=>r.c===0x202c2e)){trimProof.rows=rows;trimProof.capture=false;}}
  }finally{this.bindBuffer(this.ARRAY_BUFFER,old);}}
  return f.apply(this,args);};
 """)
 p.goto('http://localhost/next/?renderer=webgl',wait_until='domcontentloaded');p.get_by_text('ПРОДОЛЖИТЬ',exact=True).click();p.wait_for_selector('#hud');print('HUD',p.locator('#worldInfo').text_content(),flush=True)
 p.wait_for_function("document.querySelector('#game').dataset.rendererStatus==='webgl'",polling=500)
 p.locator('#game').dispatch_event('wheel',{'deltaY':-650});p.wait_for_timeout(500)
 p.evaluate("window.trimProof.capture=true")
 p.wait_for_function("trimProof.rows.length>=4",polling=500)
 rows=p.evaluate("trimProof.rows");print('MATERIALS',rows,flush=True)
 seals=[r for r in rows if r['c']==0x202c2e];housing=[r for r in rows if r['c']==0x202525 and r['y']>1.14 and abs(r['x']+142.31)<.02]
 expected=os.environ.get('DAWN_EXPECT_TRIM','1')=='1';assert len(seals)==6 and len(housing)==4,(seals,housing)
 assert all(abs(r['pbr'][0]-(.96 if expected else .14))<1e-6 for r in seals),seals
 assert all(abs(r['pbr'][0]-(.58 if expected else .14))<1e-6 for r in housing),housing
 glass=[r for r in rows if r['c']==0x9b9d91];assert len(glass)==2 and all(abs(r['pbr'][0]-.14)<1e-6 for r in glass),glass
 p.screenshot(path=os.environ['DAWN_SHOT'])
 Path(os.environ['DAWN_SHOT'].replace('.png','.json')).write_text(json.dumps(rows,indent=2))
 assert not errors,errors;print('PASS',scene,quality,'errors',errors,flush=True);b.close()
