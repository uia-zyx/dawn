import {MaterialPluginBase} from "@babylonjs/core/Materials/materialPluginBase";
import type {Material} from "@babylonjs/core/Materials/material";
import type {UniformBuffer} from "@babylonjs/core/Materials/uniformBuffer";
import {RawTexture} from "@babylonjs/core/Materials/Textures/rawTexture";
import {Texture} from "@babylonjs/core/Materials/Textures/texture";
import {Vector4} from "@babylonjs/core/Maths/math.vector";
import type {Scene} from "@babylonjs/core/scene";
import {heightFogProfile,shaftStrength,localFogTransmission,MistGrid,mistGridSize,mistGridSpan,mistGridSpacing} from "../config/heightFog";
import {cameraHeight,cameraDepth} from "../config/cameraView";
import {sunlightDirection} from "../config/valleyLight";
import {shore,elevation} from "./region";
import {sky} from "./skyState";
import {world} from "./state";
import {heightFogGLSL} from "./heightFogShader";
import {canopyFogBindings} from "./contactShade";
import {graphics} from "./render";

const shoreGrid=new MistGrid();
const profile=new Vector4(0,0,0,3.2),grid=new Vector4(0,0,1/mistGridSpan,0),key=new Vector4(),shaft=new Vector4();
const spriteFogProfile={lowDensity:0,coastDensity:0,scale:3.2};
const reduced=window.matchMedia("(prefers-reduced-motion: reduce)");
let texture:RawTexture|undefined,installed=false,referenceHeight=0,targetHeight=0,lastElapsed=0,baseX=Infinity,baseZ=Infinity,baseSeed="";
const names=["earth","blocks","plants-cutout","character-skin"];
class HeightFogReceiver extends MaterialPluginBase{
  constructor(material:Material,private readonly mask:Texture,private readonly canopy:Texture,private readonly canopyGrid:Vector4){
    super(material,"DawnHeightFog",130,{},true,true);
    this.doNotSerialize=true;
  }
  getClassName(){return "DawnHeightFog";}
  getSamplers(a:string[]){a.push("dawnMistShore","dawnMistCanopy");}
  getUniforms(){
    return {ubo:["dawnMistProfile","dawnMistGrid","dawnMistKey","dawnMistShaft","dawnMistCanopyGrid"].map(name=>({name,size:4,type:"vec4"})),
      fragment:"uniform vec4 dawnMistProfile,dawnMistGrid,dawnMistKey,dawnMistShaft,dawnMistCanopyGrid;"};
  }
  bindForSubMesh(b:UniformBuffer){
    const active=world.state==="playing";
    b.updateFloat4("dawnMistProfile",profile.x,active?profile.y:0,active?profile.z:0,profile.w);
    b.updateFloat4("dawnMistGrid",grid.x,grid.y,grid.z,grid.w);
    b.updateFloat4("dawnMistKey",key.x,key.y,key.z,key.w);
    b.setTexture("dawnMistShore",this.mask);
    b.setTexture("dawnMistCanopy",this.canopy);
    b.updateFloat4("dawnMistShaft",shaft.x,shaft.y,active?shaft.z:0,shaft.w);
    const c=this.canopyGrid;b.updateFloat4("dawnMistCanopyGrid",c.x,c.y,c.z,c.w);
  }
  getCustomCode(stage:string):Record<string,string>|null{
    if(stage!=="fragment")return null;
    // Leave Babylon's existing distance-fog (and its film settings) intact.
    // This extra Beer-Lambert term runs after AO, pixel lighting and shadows.
    return {
      CUSTOM_FRAGMENT_DEFINITIONS:heightFogGLSL,
      "!finalColor\\.rgb=mix\\(vFogColor,finalColor\\.rgb,fog\\);":`
        finalColor.rgb=mix(vFogColor,finalColor.rgb,fog);
        float dawnLocalClear=dawnFogClear(vPositionW,abs(vFogDistance.z),dawnMistProfile,dawnMistGrid);
        finalColor.rgb=mix(dawnShaftTint(vFogColor,vPositionW,abs(vFogDistance.z),dawnMistProfile,dawnMistKey,dawnMistShaft,dawnMistCanopyGrid),finalColor.rgb,dawnLocalClear);
      `,
    };
  }
}
export function prepareHeightFog(scene:Scene){
  if(!texture){
    texture=RawTexture.CreateRGBATexture(shoreGrid.data,mistGridSize,mistGridSize,scene,
      false,false,Texture.BILINEAR_SAMPLINGMODE);
    texture.name="dawn-local-shore-mist";
    texture.gammaSpace=false;texture.wrapU=texture.wrapV=Texture.CLAMP_ADDRESSMODE;
  }
  if(!installed){
    const receivers=names.map(name=>scene.getMaterialByName(name)).filter((m):m is Material=>!!m);
    if(receivers.length===names.length){
      const canopy=canopyFogBindings(scene);
      receivers.forEach(m=>new HeightFogReceiver(m,texture!,canopy.texture,canopy.grid));installed=true;
    }
  }
  return texture;
}
/** Called once per gameplay render after camera movement; the shore atlas
 * updates only on snapped movement or seed change. No fog mesh or pass. */
export function updateHeightFog(scene:Scene){
  const tex=prepareHeightFog(scene),p=world.player;
  if(shoreGrid.update(p.x,p.z,world.seed,shore)>0)tex.update(shoreGrid.data);
  const jumped=baseSeed!==world.seed||Math.abs(p.x-baseX)>64||Math.abs(p.z-baseZ)>64||world.elapsed<lastElapsed;
  if(jumped||Math.abs(p.x-baseX)>8||Math.abs(p.z-baseZ)>8){
    baseSeed=world.seed;baseX=p.x;baseZ=p.z;
    // Preserve valley inversion: nearby low point, not the top of a hill.
    // The general cloud/haze still covers high mountains in bad weather.
    targetHeight=Math.min(elevation(p.x,p.z),elevation(p.x+8,p.z),elevation(p.x-8,p.z),
      elevation(p.x,p.z+8),elevation(p.x,p.z-8));
  }
  referenceHeight=jumped?targetHeight:referenceHeight+(targetHeight-referenceHeight)*(1-Math.exp(-Math.max(0,world.elapsed-lastElapsed)*.75));
  lastElapsed=world.elapsed;
  const mood=heightFogProfile(world.dayTime,scene.fogDensity,world.groundWetness,sky.storm,graphics.active==="high");
  profile.set(referenceHeight,mood.lowDensity,mood.coastDensity,mood.scale);
  spriteFogProfile.lowDensity=mood.lowDensity;spriteFogProfile.coastDensity=mood.coastDensity;spriteFogProfile.scale=mood.scale;
  grid.set(shoreGrid.originX,shoreGrid.originZ,1/mistGridSpan,reduced.matches?0:world.elapsed);
  const direction=sunlightDirection(world.dayTime);
  key.set(-direction.x,-direction.z,mood.daylight,mood.warmth);
  const inv=1/Math.max(.22,-direction.y);
  shaft.set(direction.x*inv,direction.z*inv,shaftStrength(world.dayTime,sky.storm,sky.rain,sky.snow,graphics.active==="high"&&world.shadows),0);
}
/** Water and particles use exactly the same world field as PBR terrain,
 * vehicles and people. Shared mutable vectors avoid per-frame allocation. */
export function heightFogBindings(scene:Scene){
  const mask=prepareHeightFog(scene);
  const canopy=canopyFogBindings(scene);
  return {mask,profile,grid,key,shaft,canopy:canopy.texture,canopyGrid:canopy.grid};
}

/** Cheap per-sprite lookup in the already baked shoreline grid for
 * optical attenuation of fire and smoke. One scalar uniform, no extra
 * texture read or analytic exponentials per pixel of an impostor. */
function mistSample(u:number,v:number){
  return shoreGrid.data[(Math.max(0,Math.min(mistGridSize-1,v))*mistGridSize+
    Math.max(0,Math.min(mistGridSize-1,u)))*4]/255;
}
export function localMistForSprite(x:number,y:number,z:number,depth:number){
  if(world.state!=="playing"||!Number.isFinite(shoreGrid.originX)||profile.y+profile.z<.0005)return 1;
  const up=cameraHeight/Math.hypot(cameraHeight,cameraDepth),horizontal=cameraDepth/Math.hypot(cameraHeight,cameraDepth);
  const sx=(x-shoreGrid.originX)/mistGridSpacing-.5;
  const sz=(z+horizontal*Math.min(3.2,depth*.15)-shoreGrid.originZ)/mistGridSpacing-.5;
  const i=Math.floor(sx),j=Math.floor(sz),a=sx-i,b=sz-j;
  const mask=(mistSample(i,j)*(1-a)+mistSample(i+1,j)*a)*(1-b)+(mistSample(i,j+1)*(1-a)+mistSample(i+1,j+1)*a)*b;
  const edge=Math.max(0,Math.min(1,Math.min((sx+.5)/mistGridSize,(sz+.5)/mistGridSize,
    1-(sx+.5)/mistGridSize,1-(sz+.5)/mistGridSize)/.07));
  const broad=Math.sin(x*.109+z*.083-grid.w*.054)*Math.sin(x*.044-z*.071+grid.w*.038);
  const ribbons=Math.sin(x*.154+z*.046+1.6*broad+grid.w*.034);
  return localFogTransmission(y,depth,up,profile.x,mask*edge*edge*(3-2*edge),
    spriteFogProfile,.94+.28*broad+.15*ribbons);
}
