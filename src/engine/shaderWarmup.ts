import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { Matrix } from "@babylonjs/core/Maths/math.vector";
import type { Material } from "@babylonjs/core/Materials/material";
import type { Camera } from "@babylonjs/core/Cameras/camera";
import { engine,scene,sun } from "./render";
import { prepareCloudShadows } from "./cloudShadows";
import { prepareRainMaterial } from "./rainVisual";
import { prepareWaterMaterial } from "./water";
import { prepareFireMaterials } from "./fireVisual";
import { prepareFilmGrain } from "./filmGrain";
import { ShaderWarmupBudget,type WarmupJob,type WarmupStats } from "../config/shaderWarmupBudget";

type Mode="game"|"film";
const runs=new Map<Mode,ShaderWarmupBudget>();
const results=new Map<Mode,WarmupStats>();
const game=document.getElementById("game")!;
let published:Mode|undefined;
export const shaderWarmupStats=()=>results.get("game")??results.get("film");
const dummy=(name:string,mat:Material,kind:"earth"|"plant"|"rain"|"plain"|"instance",shadow=false)=>{
  let m:Mesh;
  if(kind==="instance"){
    m=CreateBox("warm-"+name,{size:1},scene);
    m.thinInstanceSetBuffer("matrix",Float32Array.from(Matrix.Identity().m),16,true);
    m.thinInstanceSetBuffer("color",new Float32Array([.6,.6,.6,1]),4,true);
    m.thinInstanceSetBuffer("dawnPbr",new Float32Array([.8,0,.03,.2]),4,true);
    m.thinInstanceSetBuffer("dawnPixelPart",new Float32Array([1,1,1,1]),4,true);
    m.thinInstanceCount=1;
  }else{
    m=new Mesh("warm-"+name,scene);
    const data=new VertexData();
    data.positions=[0,0,0,0,0,1,1,0,0];data.indices=[0,1,2];
    data.normals=[0,1,0,0,1,0,0,1,0];data.uvs=[0,0,0,1,1,0];
    if(kind!=="plain")data.colors=[1,1,1,1,1,1,1,1,1,1,1,1];
    data.applyToMesh(m);
    if(kind==="earth"||kind==="plant")m.setVerticesData("dawnSurface",new Float32Array([0,0,0,1,0,0,0,1,0,0,0,1]),false,4);
    if(kind==="earth")m.setVerticesData("dawnWinter",new Float32Array(9),false,3);
  }
  m.material=mat;m.receiveShadows=shadow;m.isPickable=false;
  // Compile with exact vertex/instance layouts, but never render a preview
  // object, change a collider or add it to the shadow caster render list.
  m.setEnabled(false);
  return m;
};
function materialJob(name:string,mat:Material,kind:Parameters<typeof dummy>[2],shadow:boolean,mode:Mode):WarmupJob{
  let mesh:Mesh|undefined;
  return {name,ready(){
    mesh??=dummy(name,mat,kind,shadow);
    const previous=scene.shadowsEnabled,previousSun=sun.shadowEnabled;
    try{
      // Day/no-shadow variants must already exist before sun reaches the
      // horizon. Film lighting has its own enabled shadow-casting lamp.
      scene.shadowsEnabled=shadow;
      if(mode==="game")sun.shadowEnabled=shadow;
      const sub=mesh.subMeshes[0],inst=kind==="instance";
      if(mat.getClassName()==="ShaderMaterial")return mat.isReady(mesh,inst);
      return !!sub&&mat.isReadyForSubMesh(mesh,sub,inst)&&!!sub.effect&&sub.effect.isReady();
    }finally{
      if(mode==="game")sun.shadowEnabled=previousSun;
      scene.shadowsEnabled=previous;
    }
  },dispose(){mesh?.dispose();}};
}
function shadowJob(mode:Mode,mat:Material):WarmupJob{
  let mesh:Mesh|undefined;
  return {name:mode+"-depth",ready(){
    mesh??=dummy("depth",mat,"instance",true);
    const light=mode==="game"?sun:scene.lights.find(l=>l.isEnabled()&&l.getShadowGenerator());
    const generator=light?.getShadowGenerator();
    if(!generator)return true;
    return generator.isReady(mesh.subMeshes[0],true,false);
  },dispose(){mesh?.dispose();}};
}
function jobs(mode:Mode,view:Camera){
  const out:WarmupJob[]=[];
  prepareCloudShadows(scene);
  for(const [name,kind] of [["blocks","instance"],["character-skin","instance"],["earth","earth"],["plants-cutout","plant"]] as const){
    const mat=scene.getMaterialByName(name);
    if(!mat||mode==="film"&&(kind==="earth"||kind==="plant"))continue;
    // Skin and body do not receive terrain shadows in the actual game.
    out.push(materialJob(name+"-unshadowed",mat,kind,false,mode));
    if(name!=="character-skin")out.push(materialJob(name+"-shadowed",mat,kind,true,mode));
  }
  const blocks=scene.getMaterialByName("blocks");if(blocks)out.push(shadowJob(mode,blocks));
  if(mode==="game"){
    // Always use the actual shared material, even in a dry inland scene.
    // The first drop or burning grass cannot trigger a new material build.
    out.push(materialJob("river",prepareWaterMaterial(),"plain",false,mode));
    out.push(materialJob("rain-ribbons",prepareRainMaterial(),"rain",false,mode));
    const flames=prepareFireMaterials();
    flames.forEach((m,i)=>out.push(materialJob("fire-"+i,m,"plain",false,mode)));
  }
  out.push({name:"film-grain",ready:()=>prepareFilmGrain(view,engine)});
  return out;
}
/** Call before a visible frame only once per lighting context and device.
 * Warmed shaders remain in Babylon's engine effect cache after dummy disposal. */
export function precompileFrameShaders(mode:Mode,view:Camera,now:number){
  // A player can skip a cut before warming its remaining shaders. Release
  // any temporary mesh immediately instead of retaining a half-finished job.
  for(const [other,run] of runs)if(other!==mode&&!results.get(other)?.done){
    run.cancel();runs.delete(other);results.delete(other);
  }
  const finished=results.get(mode);
  if(finished?.done){
    if(published!==mode){game.dataset.shaderWarmup=JSON.stringify(finished);published=mode;}
    return finished;
  }
  let run=runs.get(mode);
  if(!run){run=new ShaderWarmupBudget(mode,jobs(mode,view));runs.set(mode,run);}
  const result=run.step(now);results.set(mode,result);
  game.dataset.shaderWarmup=JSON.stringify(result);published=mode;
  return result;
}
export function resetShaderWarmup(){
  for(const run of runs.values())run.cancel();
  runs.clear();results.clear();published=undefined;delete game.dataset.shaderWarmup;
}
