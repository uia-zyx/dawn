import { Engine } from "@babylonjs/core/Engines/engine";
import type { WebGPUEngine } from "@babylonjs/core/Engines/webgpuEngine";
let prepared:Engine|WebGPUEngine|undefined;
export function installRenderer(value:Engine|WebGPUEngine){prepared=value;}
export function rendererFor(canvas:HTMLCanvasElement){return prepared??new Engine(canvas,true,{stencil:true});}
