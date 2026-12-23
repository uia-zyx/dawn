"""Use the exact game GLSL shader and a real alpha-compositing WebGL2 target.
Tests water column depth, actual background contribution, marsh/rain attenuation
and dry shore discard, without relying on a hypothetical CPU opacity formula.
The separate height-fog-browser.py checks the full game renderer.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
import re,os,shutil,math,json

root=Path(__file__).resolve().parents[1]
water=(root/'src/engine/water.ts').read_text()
fog=(root/'src/engine/heightFogShader.ts').read_text()
fog=re.search(r'export const heightFogGLSL=/\* glsl \*/`(.*?)`;',fog,re.S).group(1)
camera=(root/'src/config/cameraView.ts').read_text()
h,d=map(float,re.search(r'cameraHeight=(\d+),cameraDepth=(\d+)',camera).groups())
fog=fog.replace('${up}',str(h/math.hypot(h,d))).replace('${horizontal}',str(d/math.hypot(h,d)))
v=re.search(r'const vertexSource = `(.*?)`;',water,re.S).group(1)
f=re.search(r'const fragmentSource = `(.*?)`;',water,re.S).group(1).replace('${heightFogGLSL}',fog)
# Babylon's WebGL2 shader processor translates legacy GLSL varying and
# sampling syntax; this harness performs the same minimal translation.
v='#version 300 es\n'+v.replace('attribute ','in ').replace('varying ','out ')
f='#version 300 es\nprecision highp float;\nout vec4 result;\n'+f.replace('varying ','in ').replace('texture2D(','texture(').replace('gl_FragColor','result')
with sync_playwright() as a:
 b=a.chromium.launch(executable_path=os.environ.get('DAWN_CHROMIUM',shutil.which('chromium')),args=['--enable-unsafe-swiftshader'])
 p=b.new_page(offline=True)
 p.set_content('<canvas id="water" width="64" height="64"></canvas>')
 result=p.evaluate('''([v,f])=>{
 const canvas=document.getElementById('water'),gl=canvas.getContext('webgl2',{alpha:true,antialias:false,preserveDrawingBuffer:true,premultipliedAlpha:false});
 if(!gl)throw Error('WebGL2 unavailable');
 function compile(kind,source){const s=gl.createShader(kind);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;}
 const program=gl.createProgram();gl.attachShader(program,compile(gl.VERTEX_SHADER,v));gl.attachShader(program,compile(gl.FRAGMENT_SHADER,f));gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 gl.useProgram(program);
 const verts=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,verts);
 gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,0,-1,1,0,-1,-1,0,1,1,0,1]),gl.STATIC_DRAW);
 const pos=gl.getAttribLocation(program,'position');gl.enableVertexAttribArray(pos);gl.vertexAttribPointer(pos,3,gl.FLOAT,false,0,0);
 const uv=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,uv);const attr=gl.getAttribLocation(program,'uv');gl.enableVertexAttribArray(attr);gl.vertexAttribPointer(attr,2,gl.FLOAT,false,0,0);
 const loc=n=>gl.getUniformLocation(program,n),u=(n,val)=>gl.uniform1f(loc(n),val);
 gl.uniformMatrix4fv(loc('worldViewProjection'),false,new Float32Array([1,0,0,0,0,0,1,0,0,1,0,0,0,0,0,1]));
 gl.uniformMatrix4fv(loc('view'),false,new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]));
 u('time',0);u('light',1);u('rain',0);u('sunset',0);u('swim',0);u('fogDensity',0);u('sunElevation',.7);
 gl.uniform2f(loc('actor'),10,10);gl.uniform2f(loc('sunRay'),-1,0);
 gl.uniform3f(loc('fogColor'),.6,.6,.6);
 gl.uniform4f(loc('dawnMistProfile'),0,0,0,3.2);gl.uniform4f(loc('dawnMistGrid'),0,0,1/160,0);gl.uniform4f(loc('dawnMistKey'),0,0,0,0);
 const tex=gl.createTexture();gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([0,0,0,255]));
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);gl.uniform1i(loc('dawnMistShore'),0);
 gl.viewport(0,0,64,64);gl.disable(gl.DEPTH_TEST);
 function frame(depth,marsh,rain,background,blend){
   gl.bindBuffer(gl.ARRAY_BUFFER,uv);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([depth,marsh,depth,marsh,depth,marsh,depth,marsh]),gl.STATIC_DRAW);
   u('rain',rain);gl.clearColor(...background,1);gl.clear(gl.COLOR_BUFFER_BIT);
   if(blend){gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);}else gl.disable(gl.BLEND);
   gl.drawArrays(gl.TRIANGLE_STRIP,0,4);const rgba=new Uint8Array(4);gl.readPixels(31,31,1,1,gl.RGBA,gl.UNSIGNED_BYTE,rgba);return Array.from(rgba);
 }
 const rows=[];
 for(const depth of [-.1,.015,.1,.25,.5,1,1.445])for(const marsh of [0,1])for(const rain of [0,1]){
   const raw=frame(depth,marsh,rain,[0,0,0],false);
   const red=frame(depth,marsh,rain,[1,0,0],true);
   const green=frame(depth,marsh,rain,[0,1,0],true);
   const background=Math.abs(red[0]-green[0])/255;
   rows.push({depth,marsh,rain,alpha:raw[3]/255,background,red,green});
 }
 return {rows,error:gl.getError()};
 }''',[v,f])
 assert result['error']==0,result
 rows=result['rows']
 get=lambda d,m=0,r=0:next(x for x in rows if x['depth']==d and x['marsh']==m and x['rain']==r)
 # Dry ground: no shader output, and untouched opaque background.
 assert get(-.1)['red'][:3]==[255,0,0] and get(-.1)['green'][:3]==[0,255,0],get(-.1)
 assert get(.1)['background']>.65 and get(.25)['background']>.5,get(.25)
 assert get(1.445)['background']<.25,get(1.445)
 for m in (0,1):
  for r in (0,1):
   active=[get(d,m,r) for d in (.015,.1,.25,.5,1,1.445)]
   assert all(b['alpha']>=a['alpha']-.008 for a,b in zip(active,active[1:])),active
   assert all(abs(x['background']-(1-x['alpha']))<.016 for x in active),active
 assert get(.5,1,0)['background']<get(.5,0,0)['background']-.15
 assert get(.5,0,1)['background']<get(.5,0,0)['background']
 print('PASS actual shader alpha and background transmission',json.dumps({'clear':[get(d) for d in (.1,.25,.5,1,1.445)],'marsh':get(.5,1,0),'rain':get(.5,0,1)}),flush=True)
 b.close()
