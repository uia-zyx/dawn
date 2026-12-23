import { GrainPostProcess } from "@babylonjs/core/PostProcesses/grainPostProcess";
import { ShaderStore } from "@babylonjs/core/Engines/shaderStore";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import type { Camera } from "@babylonjs/core/Cameras/camera";
import type { AbstractEngine } from "@babylonjs/core/Engines/abstractEngine";
import "@babylonjs/core/Shaders/grain.fragment";
import "@babylonjs/core/Shaders/postprocess.vertex";
import {filmGrainIntensity,parseFilmGrain} from "../config/filmGrain";
import type {ResolvedQuality} from "../config/graphicsPresets";
// Preserve Babylon's native camera postprocess and uniform binding, while
// replacing its strong uniform dither with fine, zero-mean triangular grain.
// It stays monochrome and vanishes in deep shadows and white highlights.
ShaderStore.ShadersStore["grainPixelShader"]=`
  #include<helperFunctions>
  uniform sampler2D textureSampler;
  uniform float intensity;
  uniform float animatedSeed;
  varying vec2 vUV;
  void main(void){
    vec4 frame=texture2D(textureSampler,vUV);
    vec2 pixel=floor(gl_FragCoord.xy)+vec2(animatedSeed*208.4,animatedSeed*97.1);
    float n=(getRand(pixel)+getRand(pixel+vec2(23.7,53.4))-1.);
    float lum=getLuminance(frame.rgb);
    float grainAmount=smoothstep(.12,.32,lum)*(1.-smoothstep(.68,.92,lum));
    float speck=n*(intensity/255.)*grainAmount;
    gl_FragColor=vec4(clamp(frame.rgb+vec3(speck),0.,1.),frame.a);
  }
`;
const reduced=matchMedia("(prefers-reduced-motion: reduce)");
let enabled=true;
try{enabled=parseFilmGrain(localStorage.getItem("ds.grain"));}catch{}
export const filmGrainEnabled=()=>enabled;
export function toggleFilmGrain(){
  enabled=!enabled;
  try{localStorage.setItem("ds.grain",String(enabled));}catch{}
}
const passes=new WeakMap<Camera,{pass:GrainPostProcess;attached:boolean;slot:number|null}>();
function createGrain(view:Camera,engine:AbstractEngine){
  const pass=new GrainPostProcess("film-stock-grain",1,null,Texture.NEAREST_SAMPLINGMODE,engine,false);
  const entry={pass,attached:false,slot:null};
  passes.set(view,entry);
  view.onDisposeObservable.addOnce(()=>pass.dispose());
  return entry;
}
/** Build the postprocess shader without attaching it to a visible camera. */
export function prepareFilmGrain(view:Camera,engine:AbstractEngine){
  if(!enabled)return true;
  const entry=passes.get(view)??createGrain(view,engine);
  return entry.pass.isReady();
}
/** Native final image pass on gameplay and film camera; HUD is DOM and
 * remains clean. Keep grain zero during framebuffer readiness probes so it
 * cannot make a blank scene look like geometry. */
export function updateFilmGrain(view:Camera,engine:AbstractEngine,quality:ResolvedQuality,film:boolean,allow:boolean,checking:boolean){
  let entry=passes.get(view);
  if(!enabled){
    if(entry?.attached){view.detachPostProcess(entry.pass);entry.attached=false;}
    return;
  }
  if(!allow){if(entry?.attached){view.detachPostProcess(entry.pass);entry.attached=false;}return;}
  entry??=createGrain(view,engine);
  if(!entry.attached&&entry.pass.isReady()){
    entry.slot=view.attachPostProcess(entry.pass,entry.slot);entry.attached=true;
  }
  entry.pass.intensity=checking?0:filmGrainIntensity(quality,film);
  entry.pass.animated=!reduced.matches;
}
