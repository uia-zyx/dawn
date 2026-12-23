"""Validate complete native WGSL modules and pipeline IO on a browser WebGPU device.
Babylon's pseudo declarations are expanded here as standard WGSL, not transpiled.
The test checks compilation, not a fully rendered Babylon WebGPU game."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import re,os,shutil,math
root=Path(__file__).resolve().parents[1]
s=(root/'src/engine/weatherWGSL.ts').read_text()
fog=(root/'src/engine/heightFogShader.ts').read_text()
fog=re.search(r'export const heightFogWGSL=/\* wgsl \*/`(.*?)`;',fog,re.S).group(1)
camera=(root/'src/config/cameraView.ts').read_text()
h,d=map(float,re.search(r'cameraHeight=(\d+),cameraDepth=(\d+)',camera).groups())
fog=fog.replace('${up}',str(h/math.hypot(h,d))).replace('${horizontal}',str(d/math.hypot(h,d)))
fog=fog.replace('var dawnMistShoreSampler : sampler;','@group(0) @binding(1) var dawnMistShoreSampler : sampler;').replace('var dawnMistShore : texture_2d<f32>;','@group(0) @binding(2) var dawnMistShore : texture_2d<f32>;')
fog=fog.replace('var dawnMistCanopySampler : sampler;','@group(0) @binding(3) var dawnMistCanopySampler : sampler;').replace('var dawnMistCanopy : texture_2d<f32>;','@group(0) @binding(4) var dawnMistCanopy : texture_2d<f32>;')
s=s.replace('${heightFogWGSL}',fog)
shaders={name:body for name,body in re.findall(r'export const (\w+WGSL)=`(.*?)`;',s,re.S)}

def declarations(code,kind):return re.findall(r'^'+kind+r'\s+(\w+)\s*:\s*([^;]+);',code,re.M)
def body(code):return re.sub(r'^(?:attribute|uniform|varying)\s+\w+\s*:\s*[^;]+;\s*\n','',code,flags=re.M)
def modules(prefix):
 v=shaders[prefix+'VertexWGSL'];f=shaders[prefix+'FragmentWGSL']
 attrs=declarations(v,'attribute');vary=declarations(v,'varying');assert dict(vary)==dict(declarations(f,'varying'))
 uniforms=dict(declarations(v,'uniform')+declarations(f,'uniform'))
 header='struct Uniforms { '+''.join(f'{k}:{t},' for k,t in uniforms.items())+'}; @group(0) @binding(0) var<uniform> uniforms:Uniforms;\n'
 header+='struct VertexInputs {'+''.join(f'@location({i}) {k}:{t},' for i,(k,t) in enumerate(attrs))+'};\n'
 header+='struct FragmentInputs {@builtin(position) position:vec4f,'+''.join(f'@location({i}) {k}:{t},' for i,(k,t) in enumerate(vary))+'};\n'
 header+='struct FragmentOutputs {@location(0) color:vec4f};\n'
 def expand(code,stage):
  inp='VertexInputs' if stage=='vertex' else 'FragmentInputs';out='FragmentInputs' if stage=='vertex' else 'FragmentOutputs'
  source=body(code).replace(f'fn main(input : {inp}) -> {out} {{',f'fn main(input : {inp}) -> {out} {{ let {stage}Inputs=input; var {stage}Outputs:{out};')
  at=source.rfind('}');source=source[:at]+f'return {stage}Outputs;'+source[at:]
  return header+source
 return {'name':prefix,'vertex':expand(v,'vertex'),'fragment':expand(f,'fragment'),'attrs':attrs}
with sync_playwright() as a:
 b=a.chromium.launch(executable_path=os.environ.get('DAWN_CHROMIUM',shutil.which('chromium')),args=['--enable-unsafe-webgpu','--enable-unsafe-swiftshader'])
 p=b.new_page(offline=True);p.route('http://localhost/',lambda r:r.fulfill(body='<body>WGSL validation</body>',content_type='text/html'));p.goto('http://localhost/')
 result=p.evaluate('''async shaders=>{const adapter=await navigator.gpu?.requestAdapter();if(!adapter)return {available:false};const device=await adapter.requestDevice();const rows=[];
 for(const source of shaders){const v=device.createShaderModule({code:source.vertex}),f=device.createShaderModule({code:source.fragment});const info=await Promise.all([v.getCompilationInfo(),f.getCompilationInfo()]);const errors=info.flatMap(x=>x.messages.filter(m=>m.type==='error').map(m=>({line:m.lineNum,message:m.message})));
 let pipeline=false,pipelineError='';if(!errors.length){try{let offset=0;const attributes=source.attrs.map(([name,type],shaderLocation)=>{const count=+type.match(/vec(\\d)/)[1];const x={shaderLocation,offset,format:'float32x'+count};offset+=count*4;return x;});await device.createRenderPipelineAsync({layout:'auto',vertex:{module:v,entryPoint:'main',buffers:[{arrayStride:offset,attributes}]},fragment:{module:f,entryPoint:'main',targets:[{format:'rgba8unorm'}]},primitive:{topology:'triangle-list'}});pipeline=true;}catch(e){pipelineError=String(e);}}
 rows.push({name:source.name,errors,pipeline,pipelineError});} return {available:true,adapter:adapter.info.architecture,rows}; }''',[modules('water'),modules('rain')]);print(result,flush=True)
 assert result.get('available'),result
 assert all(not x['errors'] for x in result['rows']),result
 # Pipeline validation is useful, but a software device may be lost compiling it.
 # Do not silently call that a render success.
 assert all(x['pipeline'] for x in result['rows']),result
 b.close()
