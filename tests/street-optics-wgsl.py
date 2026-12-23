"""Compile the exact streethood WGSL expression with a native WebGPU pipeline.
This checks the inserted shader expression, not a fully initialized game."""
from pathlib import Path
import re,os,shutil
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
src=(root/'src/engine/streetOptics.ts').read_text()
cfg=(root/'src/config/streetOptics.ts').read_text()
factor=re.search(r'const factor=`(.*?)`;',src,re.S).group(1).replace('{X}','0')
for name in ['lowCos','fullCos']:
 value=re.search(name+r':([.\d]+)',cfg).group(1)
 factor=factor.replace('${streetOptics.'+name+'}','0'+value if value.startswith('.') else value)
code='''struct Light {vLightFalloff:vec4f};
struct PreInfo {lightDistanceSquared:f32,attenuation:f32,L:vec3f};
@group(0) @binding(0) var<storage, read_write> out:array<f32>;
@compute @workgroup_size(1) fn main(){
 var light0=Light(vec4f(15.,1./225.,.40,.025));
 var preInfo=PreInfo(4.,.25,vec3f(0.,1.,0.));
 '''+factor+'''out[0]=preInfo.attenuation;
 light0.vLightFalloff=vec4f(15.,1./225.,0.,0.);
 preInfo.attenuation=.25;
 '''+factor+'''out[1]=preInfo.attenuation;}'''
with sync_playwright() as a:
 b=a.chromium.launch(executable_path=os.environ.get('DAWN_CHROMIUM',shutil.which('chromium')),args=['--enable-unsafe-webgpu','--enable-unsafe-swiftshader'])
 p=b.new_page(offline=True);p.route('http://localhost/',lambda r:r.fulfill(body='<body>WGSL validation</body>',content_type='text/html'));p.goto('http://localhost/')
 result=p.evaluate('''async code=>{const adapter=await navigator.gpu?.requestAdapter();if(!adapter)return {available:false};const device=await adapter.requestDevice();
 const shader=device.createShaderModule({code});const info=await shader.getCompilationInfo();const errors=info.messages.filter(m=>m.type==='error').map(m=>m.message);
 if(errors.length)return {available:true,errors};
 const pipeline=await device.createComputePipelineAsync({layout:'auto',compute:{module:shader,entryPoint:'main'}});
 const output=device.createBuffer({size:8,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC});
 const read=device.createBuffer({size:8,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST});
 const group=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:output}}]});
 const enc=device.createCommandEncoder();const pass=enc.beginComputePass();pass.setPipeline(pipeline);pass.setBindGroup(0,group);pass.dispatchWorkgroups(1);pass.end();enc.copyBufferToBuffer(output,0,read,0,8);device.queue.submit([enc.finish()]);
 await read.mapAsync(GPUMapMode.READ);return {available:true,adapter:adapter.info.architecture,errors,values:Array.from(new Float32Array(read.getMappedRange()))};}''',code)
 print(result,flush=True)
 assert result['available'] and not result['errors'],result
 assert abs(result['values'][0]-.25*4/4.16)<1e-6 and abs(result['values'][1]-.25)<1e-6,result
 b.close()
