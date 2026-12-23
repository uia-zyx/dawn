"""Compile the actual fog/mineral/urban GLSL helpers with Babylon's same
GLSLang -> Tint WASM chain, then validate the resulting WGSL on WebGPU.
No diagnostic suppression. Separate fragment-varying condition exercises
exactly the uniformity rule that failed in the Windows WebGPU report."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import math, mimetypes, os, re, shutil
root=Path(__file__).resolve().parents[1]

def shader(path,name):
    s=(root/path).read_text()
    return re.search(r'export const '+name+r'=/\* glsl \*/`(.*?)`;',s,re.S).group(1)

fog=shader('src/engine/heightFogShader.ts','heightFogGLSL')
camera=(root/'src/config/cameraView.ts').read_text()
h,d=map(float,re.search(r'cameraHeight=(\d+),cameraDepth=(\d+)',camera).groups())
fog=fog.replace('${up}',str(h/math.hypot(h,d))).replace('${horizontal}',str(d/math.hypot(h,d)))
domain=shader('src/config/materialDomain.ts','materialDomainGLSL')
mineral=shader('src/engine/materialGrain.ts','mineralSamplingGLSL')
urban=shader('src/engine/urbanMaterials.ts','urbanGroundGLSL').replace('${artDirection.hardSurfaceDetail}','.62')
source='#version 450\nlayout(location=0) in vec3 p;\nlayout(location=0) out vec4 color;\n'+fog+domain+mineral+urban
for i,name in enumerate(('dawnMistShore','dawnMineralMap')):
    source=source.replace('uniform sampler2D '+name+';',f'layout(set=0,binding={i*2}) uniform texture2D {name}Texture;\nlayout(set=0,binding={i*2+1}) uniform sampler {name}Sampler;\n#define {name} sampler2D({name}Texture,{name}Sampler)\n')
source+='''
void main(){
  vec3 px=dFdx(p),py=dFdy(p);
  DawnDomain d=dawnDomain(p.xz);
  vec2 dx=dFdx(d.uv),dy=dFdy(d.uv);
  float result=dawnFogClear(p,abs(p.z),vec4(0.,.04,.05,3.),vec4(0.,0.,.01,0.));
  if(p.y>.1){result+=dawnRockDetail(p,normalize(p+vec3(.1)),d.uv,d.tone,px,py,dx,dy);}
  if(p.x>.2){result+=dawnUrbanToning(d.uv,p.xz,fract(p.y),.1,dx,dy,px.xz,py.xz);}
  color=vec4(vec3(result),1.);
}'''
base=root/'node_modules/@babylonjs/core/assets'
with sync_playwright() as a:
 b=a.chromium.launch(executable_path=os.environ.get('DAWN_CHROMIUM',shutil.which('chromium')),args=['--enable-unsafe-webgpu','--enable-unsafe-swiftshader'])
 p=b.new_page(offline=True)
 def serve(r):
  from urllib.parse import urlparse
  path=urlparse(r.request.url).path
  if path=='/':return r.fulfill(body='<script src="/glslang/glslang.js"></script>',content_type='text/html')
  f=base/path.lstrip('/');return r.fulfill(path=f,content_type='application/wasm' if f.suffix=='.wasm' else 'text/javascript')
 p.route('http://localhost/**',serve);p.goto('http://localhost/')
 p.evaluate("async()=>{window.glslCompiler=await glslang('/glslang/glslang.wasm');}")
 p.add_script_tag(url="http://localhost/twgsl/twgsl.js")
 result=p.evaluate('''async source=>{const gl=window.glslCompiler;const tint=await twgsl('/twgsl/twgsl.wasm');
 const spv=gl.compileGLSL(source,'fragment');const code=tint.convertSpirV2WGSL(spv,false);
 const adapter=await navigator.gpu?.requestAdapter();if(!adapter)throw Error('No browser GPU');const device=await adapter.requestDevice();
 const shader=device.createShaderModule({code});const info=await shader.getCompilationInfo();
 return {adapter:adapter.info.architecture,wgslBytes:code.length,explicitFog:code.includes('textureSampleLevel'),explicitGrad:code.includes('textureSampleGrad'),diagnostics:info.messages.map(m=>({type:m.type,line:m.lineNum,message:m.message}))};}''',source)
 print(result,flush=True)
 assert result['explicitFog'] and result['explicitGrad'],result
 assert not any(i['type']=='error' for i in result['diagnostics']),result
 b.close()
