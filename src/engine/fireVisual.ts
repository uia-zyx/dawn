import {brushLife} from "../config/brushSpread";
import {fireDetail,firePoolCaps,fireSeed,firePulse,smokePuff,fireFlamePlacement,fireEmber} from "../config/firePresentation";
import {CreatePlane} from "@babylonjs/core/Meshes/Builders/planeBuilder";
import {Mesh} from "@babylonjs/core/Meshes/mesh";
import {ShaderMaterial} from "@babylonjs/core/Materials/shaderMaterial";
import {ShaderLanguage} from "@babylonjs/core/Materials/shaderLanguage";
import {localMistForSprite} from "./heightFog";
import {Vector3,Vector4} from "@babylonjs/core/Maths/math.vector";
import {fireVertexGLSL,fireFragmentGLSL,fireVertexWGSL,fireFragmentWGSL} from "./fireShaders";
import {engine,scene,camera,lowPower} from "./render";
import {elevation} from "./region";
import {world} from "./state";
import {waterDepth} from "./river";
import {sky} from "./skyState";
import {valleyLight,sunlightDirection} from "../config/valleyLight";
import {beginFireEmbers,putFireEmber,fireEmberCount} from "./effectSprites";

type Style=0|1|2;
type Visual={x:number;y:number;z:number;w:number;h:number;style:Style;opacity?:number;seed?:number;slices?:number;heat?:number};
const pools:Record<Style,Mesh[]>={0:[],1:[],2:[]};
const used:Record<Style,number>={0:0,1:0,2:0};
const mats=new Map<Style,ShaderMaterial>();
export const fireVisuals:Visual[]=[];
const shaderParams=new Vector4(1,.5,3,1),smokeLight=new Vector4(0,1,0,1);
const fogPosition=Vector3.Zero(),viewPosition=Vector3.Zero();
let daylight=1;
function mat(style:Style){
  let material=mats.get(style);
  if(!material){
    const native=engine.isWebGPU;
    material=new ShaderMaterial("animatedFire-"+style,scene,{
      vertexSource:native?fireVertexWGSL:fireVertexGLSL,
      fragmentSource:native?fireFragmentWGSL:fireFragmentGLSL
    },{
      shaderLanguage:native?ShaderLanguage.WGSL:ShaderLanguage.GLSL,
      attributes:["position","uv"],uniforms:["world","worldViewProjection","view","time","style","fogDensity","fogColor","spriteParams","mistTransmission","smokeLight"],
      needAlphaBlending:true
    });
    material.backFaceCulling=false;material.disableDepthWrite=true;
    material.setFloat("style",style).setVector4("spriteParams",shaderParams).setFloat("mistTransmission",1).setVector4("smokeLight",smokeLight);
    material.onBindObservable.add(mesh=>{
      const v=mesh.metadata as Visual|undefined;
      const effect=mesh.subMeshes?.[0]?.effect;
      effect?.setFloat4("spriteParams",v?.opacity??1,v?.seed??.5,v?.slices??3,daylight);
      effect?.setFloat4("smokeLight",smokeLight.x,smokeLight.y,v?.heat??0,daylight);
      if(v&&scene.fogEnabled){
        fogPosition.set(v.x,v.y,v.z);
        Vector3.TransformCoordinatesToRef(fogPosition,camera.getViewMatrix(),viewPosition);
        effect?.setFloat("mistTransmission",localMistForSprite(v.x,v.y,v.z,Math.abs(viewPosition.z)));
      }else effect?.setFloat("mistTransmission",1);
    });
    mats.set(style,material);
  }
  return material;
}
/** Shader warmup still sees exactly the three shared materials and attributes. */
export function prepareFireMaterials(){return [mat(0),mat(1),mat(2)] as const;}
function add(v:Visual){
  if(used[v.style]>=firePoolCaps(lowPower)[v.style]||(v.opacity??1)<.013)return;
  fireVisuals.push(v);
  let mesh=pools[v.style][used[v.style]++];
  if(!mesh){
    mesh=CreatePlane("fire-volume-impostor",{size:1},scene);
    mesh.material=mat(v.style);
    if(v.style===1)mesh.rotation.x=Math.PI*.5;
    else mesh.billboardMode=Mesh.BILLBOARDMODE_ALL;
    mesh.isPickable=false;
    // Ground embers, flame, then smoke, grouped without depth writes.
    mesh.alphaIndex=v.style===1?10:v.style===0?11:12;
    pools[v.style].push(mesh);
  }
  mesh.metadata=v;
  mesh.position.set(v.x,v.y,v.z);
  mesh.scaling.set(v.w,v.h,1);
  mesh.setEnabled(true);
}
function end(){
  daylight=(1-valleyLight(world.dayTime,sky.storm).dark)*sky.light;
  const ray=sunlightDirection(world.dayTime);
  smokeLight.set(-ray.x,-ray.y*.674+ray.z*.739,0,daylight);
  for(const style of [0,1,2] as const)
    for(let i=used[style];i<pools[style].length;i++)pools[style][i].setEnabled(false);
  for(const m of mats.values())m.setFloat("time",world.elapsed).setFloat("fogDensity",scene.fogEnabled?scene.fogDensity:0).setColor3("fogColor",scene.fogColor);
  const el=document.getElementById("game");
  if(el){
    const stats=JSON.stringify({flame:used[0],glow:used[1],smoke:used[2],embers:fireEmberCount(),low:lowPower});
    if(el.dataset.fireVolumes!==stats)el.dataset.fireVolumes=stats;
  }
}
export function clearFireVisuals(){
  used[0]=used[1]=used[2]=0;fireVisuals.length=0;beginFireEmbers();end();
}
const dist=(x:number,z:number)=>Math.hypot(x-world.player.x,z-world.player.z);
function smoke(x:number,z:number,y:number,scale:number,seed:number,puffs:number,slices:number,fade=1){
  for(let i=0;i<puffs;i++){
    const p=smokePuff(world.elapsed,seed,i,puffs,sky.storm,scale);
    add({x:x+p.x,z:z+p.z,y:y+p.y,w:p.width,h:p.height,style:2,opacity:p.opacity*fade,seed:seed+i*.29,slices,heat:Math.pow(1-p.age,2)*fade});
  }
}
function embers(x:number,y:number,z:number,scale:number,seed:number,fade=1){
  const n=lowPower?4:dist(x,z)<13?12:dist(x,z)<24?5:0;
  for(let i=0;i<n;i++){
    const p=fireEmber(world.elapsed,seed,i,n,sky.storm,scale);
    putFireEmber({x:x+p.x,y:y+p.y,z:z+p.z,alpha:p.alpha*fade,size:p.size,angle:p.angle,color:p.color});
  }
}
export function updateFireVisuals(){
  used[0]=used[1]=used[2]=0;fireVisuals.length=0;beginFireEmbers();
  // Close campfires and burning vehicles keep their detail before a large
  // patch of distant grass spends the shared frame budget.
  const sorted=world.fires.filter(f=>f.until>world.elapsed).slice().sort((a,b)=>
    Number(!!a.cells?.length)-Number(!!b.cells?.length)||dist(a.x,a.z)-dist(b.x,b.z));
  const drawFire=(f:typeof sorted[number])=>{
    const distance=dist(f.x,f.z);
    if(distance>34&&!f.cells?.length)return;
    const seed=fireSeed(f.x,f.z),strong=!!f.origin,detail=fireDetail(distance,lowPower,strong);
    if(f.origin&&f.start!==undefined&&world.elapsed<f.start){
      const t=Math.max(0,Math.min(1,1-(f.start-world.elapsed)/.65));
      const x=f.origin.x+(f.x-f.origin.x)*t,z=f.origin.z+(f.z-f.origin.z)*t;
      add({x,z,y:elevation(x,z)+.82+Math.sin(t*Math.PI)*1.25,w:.32,h:.54,style:0,seed,slices:3});
      return;
    }
    if(f.cells?.length){
      const active=f.cells.filter(c=>world.elapsed-c.born<brushLife&&dist(c.x,c.z)<34).sort((a,b)=>dist(a.x,a.z)-dist(b.x,b.z));
      // Retain broad coverage and favor nearby cells when the budget is tight.
      const stride=Math.max(1,Math.ceil(active.length/detail.brushCells));
      for(let i=0;i<active.length;i+=stride){
        const c=active[i],age=world.elapsed-c.born,base=elevation(c.x,c.z),r=fireSeed(c.x,c.z);
        const jx=Math.sin(r*43.3)*.29,jz=Math.cos(r*56.1)*.29;
        const scale=Math.max(.16,Math.min(1,age*2.7,(brushLife-age)*.8));
        add({x:c.x+jx*.4,z:c.z+jz*.4,y:base+.05,w:1.42,h:1.42,style:1,seed:r,opacity:scale});
        const cellDetail=fireDetail(dist(c.x,c.z),lowPower);
        add({x:c.x+jx,z:c.z+jz,y:base+.58*scale,w:(.70+.34*r)*scale,
          h:(.8+.3*Math.abs(Math.sin(r*17+world.elapsed*4)))*scale*firePulse(world.elapsed,r),
          style:0,opacity:scale,seed:r,slices:cellDetail.slices});
        if(i%(stride*5)===0){smoke(c.x,c.z,base+.46,.70,r,lowPower?1:2,cellDetail.slices,scale);embers(c.x,base+.1,c.z,.65,r,scale);}
      }
      return;
    }
    const base=elevation(f.x,f.z),span=strong?4.2:f.brush?2.3:1.45;
    const fade=Math.min(1,Math.max(.15,(f.until-world.elapsed)*.6));
    add({x:f.x,z:f.z,y:base+.045,w:span*1.24,h:span*1.24,style:1,seed,opacity:fade});
    for(let i=0;i<detail.flames;i++){
      const p=fireFlamePlacement(i,detail.flames,span,seed,world.elapsed);
      const x=f.x+p.x,z=f.z+p.z, h=p.height*(strong?1.18:f.brush?.73:1.05)*fade;
      add({x,z,y:elevation(x,z)+h*.48,w:p.width*(strong?1.1:1)*fade,h,style:0,seed:seed+i*.21,slices:detail.slices,opacity:fade});
    }
    smoke(f.x,f.z,base+.48,strong?1.25:f.brush?.82:1,seed,detail.puffs,detail.slices,fade);
    embers(f.x,base+.26,f.z,strong?1.3:1.,seed,fade);
  };
  for(const f of sorted)if(!f.cells?.length)drawFire(f);
  for(const car of world.cars){
    const distance=dist(car.x,car.z);
    if(!(car.fire&&car.fire>0)||distance>34||waterDepth(car)>.10)continue;
    const x=car.x+Math.sin(car.angle)*1.13,z=car.z+Math.cos(car.angle)*1.13,y=elevation(x,z)+.9;
    const seed=fireSeed(car.x,car.z),detail=fireDetail(distance,lowPower,true);
    const count=Math.min(5,detail.flames);
    for(let i=0;i<count;i++){
      const offset=(i-(count-1)*.5)*.27, h=1.36*firePulse(world.elapsed,seed+i*.12);
      add({x:x+offset*Math.cos(car.angle),z:z-offset*Math.sin(car.angle),y:y+h*.43,w:.78,h,style:0,seed:seed+i*.13,slices:detail.slices});
    }
    smoke(x,z,y+.55,1.38,seed,detail.puffs,detail.slices);
    embers(x,y,z,1.25,seed);
  }
  for(const f of sorted)if(f.cells?.length)drawFire(f);
  end();
}
