import { Engine } from "@babylonjs/core/Engines/engine";
import { WebGPUEngine } from "@babylonjs/core/Engines/webgpuEngine";
import "@babylonjs/core/Engines/WebGPU/Extensions/index";
import { PBRBaseMaterial } from "@babylonjs/core/Materials/PBR/pbrBaseMaterial";
import { PostProcess } from "@babylonjs/core/PostProcesses/postProcess";
import glslangJs from "@babylonjs/core/assets/glslang/glslang.js?url";
import glslangWasm from "@babylonjs/core/assets/glslang/glslang.wasm?url";
import twgslJs from "@babylonjs/core/assets/twgsl/twgsl.js?url";
import twgslWasm from "@babylonjs/core/assets/twgsl/twgsl.wasm?url";
import { chooseBackend,parseRenderer } from "../config/backendChoice";
import { installRenderer } from "./rendererBackend";
import { attachTerrainWorker } from "./terrainPrefetch";

function timeout<T>(promise:Promise<T>,ms:number):Promise<T>{
  let timer:ReturnType<typeof setTimeout>;
  return Promise.race([promise,new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(new Error("GPU initialization timed out")),ms);})]).finally(()=>clearTimeout(timer));
}
/** Code-split new renderer entry. No extra WASM or workers in the old standalone build. */
export async function initializeRenderer(){
  let canvas=document.querySelector<HTMLCanvasElement>("#game")!;
  const preference=parseRenderer(new URLSearchParams(location.search).get("renderer"));
  let adapter:GPUAdapter|null|undefined=null;
  if(preference!=="webgl"&&navigator.gpu)try{adapter=await timeout(navigator.gpu.requestAdapter({powerPreference:"high-performance"}),5000);}catch{}
  const software=!!adapter&&(adapter.info?.isFallbackAdapter||/swiftshader|llvmpipe|software/i.test(adapter.info?.architecture??""));
  let reason=preference==="webgl"?"webgl-selected":software?"software-adapter":"webgpu-unavailable";
  if(chooseBackend(preference,{available:!!adapter,software})==="webgpu"){
    const gpu=new WebGPUEngine(canvas,{antialias:true,stencil:true,powerPreference:"high-performance",glslangOptions:{jsPath:glslangJs,wasmPath:glslangWasm},twgslOptions:{jsPath:twgslJs,wasmPath:twgslWasm}});
    // Existing GLSL material plugins are retained for the first compatibility stage.
    PBRBaseMaterial.ForceGLSL=true;
    PostProcess.ForceGLSL=true;
    let rejectLoss:(error:Error)=>void=()=>{};
    const loss=new Promise<never>((_,reject)=>{rejectLoss=reject;});
    const observer=gpu.onContextLostObservable.add(()=>rejectLoss(new Error("GPU device lost during initialization")));
    try{
      await timeout(Promise.race([gpu.initAsync(),loss]),12000);
      await timeout(Promise.race([gpu.prepareGlslangAndTintAsync(),loss]),25000);
      gpu.onContextLostObservable.remove(observer);
      installRenderer(gpu);canvas.dataset.backendSelection="webgpu";
      attachTerrainWorker(()=>new Worker(new URL("./terrainWorker.ts",import.meta.url),{type:"module"}));
      return;
    }catch(error){
      console.warn("Dawn Next: falling back to WebGL",error);
      gpu.onContextLostObservable.remove(observer);try{gpu.dispose();}catch{}
      PBRBaseMaterial.ForceGLSL=false;PostProcess.ForceGLSL=false;
      // An HTMLCanvas cannot be reused for a different context type.
      const fresh=canvas.cloneNode(false) as HTMLCanvasElement;canvas.replaceWith(fresh);canvas=fresh;
      reason="webgpu-initialization-failed";
    }
  }
  installRenderer(new Engine(canvas,true,{stencil:true}));canvas.dataset.backendSelection=reason;
  attachTerrainWorker(()=>new Worker(new URL("./terrainWorker.ts",import.meta.url),{type:"module"}));
}
