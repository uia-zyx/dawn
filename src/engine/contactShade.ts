import {qualityProfiles} from "../config/qualityProfiles";
import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase";
import type { Material } from "@babylonjs/core/Materials/material";
import type { UniformBuffer } from "@babylonjs/core/Materials/uniformBuffer";
import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import type { Scene } from "@babylonjs/core/scene";
import {Vector4} from "@babylonjs/core/Maths/math.vector";
import { canopyProjection,stampContact } from "../config/contactField";
import { sunlightDirection, valleyLight, hourDistance } from "../config/valleyLight";
import { world } from "./state";
import { sites,elevation,terrain,ruinKey,atBuilding } from "./region";
import {groundTriangle} from "./groundProfile";
import { chunks,destroyed } from "./world";
import {sample,seedKey} from "./scenery";
import { sky } from "./skyState";
import { graphics } from "./render";
const size=128,span=72;
const contact=new Float32Array(size*size), staticContact=new Float32Array(size*size), shaded=new Float32Array(size*size),
  pixels=new Uint8Array(size*size*4);
const heightStride=span+1,heightGrid=new Float32Array(heightStride*heightStride);
let lastSun=0,staticStamp="",carStamp="";
export const contactWork={staticBakes:0,carBakes:0,heightSamples:0};
let texture:RawTexture|undefined, installed=false, last=-Infinity, lastProbe=-Infinity, ox=0,oz=0,groundBase=0,
  lastHour=-999,seed="",suspended=false;
const saturate=(n:number)=>Math.max(0,Math.min(1,n));
const fogCanopyGrid=new Vector4(0,0,1/span,0);
let aoEnabled=true;
try{aoEnabled=localStorage.getItem("ds.ao")!=="false";}catch{}
export const ambientOcclusionEnabled=()=>aoEnabled;
export function toggleAmbientOcclusion(){aoEnabled=!aoEnabled;try{localStorage.setItem("ds.ao",String(aoEnabled));}catch{}}
class ContactShade extends MaterialPluginBase{
  constructor(material:Material,private readonly field:RawTexture,private readonly kind:string){
    super(material,"DawnLocalContact",111,{},true,true);
    this.doNotSerialize=true;
  }
  getClassName(){return "DawnLocalContact";}
  getSamplers(a:string[]){a.push("dawnContactMap");}
  getUniforms(){
    return {ubo:[{name:"dawnContactParams",size:4,type:"vec4"},{name:"dawnContactGains",size:4,type:"vec4"}],
      fragment:"uniform vec4 dawnContactParams;uniform vec4 dawnContactGains;"};
  }
  bindForSubMesh(b:UniformBuffer){
    const active=world.state==="playing"&&!suspended;
    const sun=lastSun;
    const gain=active&&aoEnabled?qualityProfiles.contact.ambient:0;
    const shade=active&&world.shadows?sun*(1-Math.max(sky.rain*.65,sky.storm*.82))*qualityProfiles.contact.canopy*(graphics.active==="high"?.36:1):0;
    b.updateFloat4("dawnContactParams",ox,oz,1/span,groundBase);
    b.updateFloat4("dawnContactGains",gain,shade,active&&aoEnabled?1:0,0);
    b.setTexture("dawnContactMap",this.field);
  }
  getCustomCode(stage:string):Record<string,string>|null{
    if(stage!=="fragment")return null;
    const hooks:Record<string,string>={
      CUSTOM_FRAGMENT_DEFINITIONS:"uniform sampler2D dawnContactMap;",
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: `
      // DAWN_CONTACT_LIGHT: contact occlusion of bounced light; canopy cuts sun only.
      float dawnContactVisibility=1.,dawnCanopyVisibility=1.;
      if(max(dawnContactGains.x,dawnContactGains.y)>.001){
        vec2 contactUv=(vPositionW.xz-dawnContactParams.xy)*dawnContactParams.z;
        if(all(greaterThan(contactUv,vec2(0.)))&&all(lessThan(contactUv,vec2(1.)))){
          vec3 aocc=textureLod(dawnContactMap,contactUv,0.).rgb;
          float heightOver=max(0.,vPositionW.y-(dawnContactParams.w+aocc.b*64.));
          float grounded=1.-smoothstep(.35,2.4,heightOver);
          float canopy=1.-smoothstep(.65,3.8,heightOver);
          float edgeFade=smoothstep(0.,.07,min(min(contactUv.x,contactUv.y),min(1.-contactUv.x,1.-contactUv.y)));
          dawnContactVisibility=1.-edgeFade*aocc.r*dawnContactGains.x*grounded*.72;
          dawnCanopyVisibility=1.-edgeFade*aocc.g*dawnContactGains.y*canopy*.56;
        }
      }
      // DAWN_GL_AO: diffuse sky/IBL visibility packed into existing
      // interpolants and terrain relief. Preserve direct sun/spot/fire.
      float dawnMaterialVisibility=1.;
      ${this.kind==="plants-cutout"?"dawnMaterialVisibility=1.-clamp(dawnSurfaceV.w-1.,0.,.46);":this.kind==="earth"?"dawnMaterialVisibility=clamp(dawnTerrainAO,.76,1.);":""}
      dawnContactVisibility=max(.36,dawnContactVisibility*mix(1.,dawnMaterialVisibility,dawnContactGains.z));
      `,
      CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION:`
        #if defined(PBR)
        finalAmbient*=dawnContactVisibility;
        #if defined(REFLECTION) && !defined(UNLIT)
        finalIrradiance*=dawnContactVisibility;
        finalRadianceScaled*=mix(1.,dawnContactVisibility,.62);
        #endif
        #endif
      `,
    };
    for(let i=0;i<6;i++)hooks["CUSTOM_LIGHT"+i+"_COLOR"]=`
       #ifdef DIRLIGHT${i}
       diffuse${i}.rgb*=dawnCanopyVisibility;
       #elif defined(HEMILIGHT${i})
       diffuse${i}.rgb*=dawnContactVisibility;
       #endif
    `;
    return hooks;
  }
}
function install(scene:Scene){
  texture=RawTexture.CreateRGBATexture(pixels,size,size,scene,false,false,Texture.BILINEAR_SAMPLINGMODE);
  texture.wrapU=texture.wrapV=Texture.CLAMP_ADDRESSMODE;
  texture.name="local-contact-and-canopy";
  for(const name of ["earth","plants-cutout","blocks","character-skin"]){
    const mat=scene.getMaterialByName(name) as Material|undefined;
    if(mat)new ContactShade(mat,texture,name);
  }
  installed=true;
}
/** The atmosphere samples the same projected canopy map as the ground. */
export function canopyFogBindings(scene:Scene){
  if(!installed)install(scene);
  return {texture:texture!,grid:fogCanopyGrid};
}
export function suspendContactShadows(){
  suspended=true;
  return ()=>{suspended=false;};
}
// Bounded 128² field, one texture update on local traversal or light change,
// no extra render pass and no per-frame allocation of new GPU resources.
export function updateContactShadows(scene:Scene){
  if(!installed)install(scene);
  const p=world.player,t=world.elapsed;
  if(!aoEnabled&&!world.shadows)return;
  lastSun=valleyLight(world.dayTime,sky.storm).sun;
  // 12m snapped centre keeps the visible camera plus a generous fade
  // margin, while reducing complete contact-map bakes during travel.
  const nextX=Math.floor(p.x/12)*12-span/2+6,nextZ=Math.floor(p.z/12)*12-span/2+6;
  const moved=ox!==nextX||oz!==nextZ||seed!==world.seed||t<last;
  if(!moved&&t>=lastProbe&&t-lastProbe<.72)return;
  lastProbe=t;
  const cars=world.cars.filter(c=>Math.abs(c.x-p.x)<40&&Math.abs(c.z-p.z)<40&&Math.abs(c.speed??0)<.85);
  const nextCars=cars.map(c=>Math.floor(c.x)+","+Math.floor(c.z)).join(";");
  const house=atBuilding(p);
  const nextStatic=world.seed+"|"+[...chunks.keys()].join(";")+"|"+destroyed.size+"|"+world.floor+
    "|"+(house?ruinKey(house):"outside");
  const needsStatic=moved||nextStatic!==staticStamp||hourDistance(world.dayTime,lastHour)>=.12;
  if(!needsStatic&&nextCars===carStamp)return;
  carStamp=nextCars;
  if(needsStatic){
    staticStamp=nextStatic;
    contactWork.staticBakes++;
    ox=nextX;oz=nextZ;last=t;lastHour=world.dayTime;seed=world.seed;
  groundBase=elevation(p.x,p.z)-32;
  fogCanopyGrid.set(ox,oz,1/span,groundBase);
  contact.fill(0);shaded.fill(0);
  const inRange=(x:number,z:number,r=5)=>x>ox-r&&x<ox+span+r&&z>oz-r&&z<oz+span+r;
  const add=(x:number,z:number,rx:number,rz:number,falloff:number,strength:number,rect=false)=>{
    if(inRange(x,z,Math.max(rx,rz)+falloff))stampContact(contact,size,span,ox,oz,{x,z,rx,rz,falloff,strength,rect});
  };
  for(const site of sites){
    if(!inRange(site.x,site.z,site.radius+6)||[0,8,12,13].includes(site.kind)||destroyed.has(ruinKey(site)))continue;
    const r=site.radius+.45;
    // Leave roof cutaways readable and do not shade an entire compound yard.
    if(site.compound||Math.abs(site.x-p.x)<r&&Math.abs(site.z-p.z)<r)continue;
    add(site.x,site.z,r,r,Math.min(3.4,1.3+site.floors*.33),.70,true);
  }
  const dir=sunlightDirection(world.dayTime),sceneSeed=seedKey(world.seed);
  for(const chunk of chunks.values()){
    if(!inRange(chunk.x0+16,chunk.z0+16,28))continue;
    for(const o of chunk.objects){
      if(o.hp<=0||o.floor&&o.floor>1||!inRange(o.x,o.z,12))continue;
      if(o.type==="tree"||o.type==="pine"){
        const pine=o.type==="pine";
        add(o.x,o.z,.55,.55,2.15,pine?.62:.68);
        // Match the exact seeded crown dimensions without regenerating
        // any geometry. Wet deciduous trees are shorter.
        const hroll=sample(sceneSeed,o.x,o.z,0),rroll=sample(sceneSeed,o.x,o.z,1);
        const h=pine?5+hroll*3.4:terrain(o.x,o.z).wet?3.7+hroll*2.1:4.2+hroll*3;
        const r=pine?1.18+rroll*.81:1.55+rroll*.92;
        for(const foot of canopyProjection(o.x,o.z,h,r,dir,.64))stampContact(shaded,size,span,ox,oz,foot);
      }else if(o.type==="rock")add(o.x,o.z,Math.max(.3,o.w*.44),Math.max(.3,o.d*.44),.76,.58);
      else if(o.type==="wall"||o.type==="compoundWall")add(o.x,o.z,o.w*.5,o.d*.5,.68,.24,true);
    }
  }
    staticContact.set(contact);
    // Geometry is metre-grid based. Sample lattice once rather than
    // thousands of repeated Map/terrain queries for sub-metre pixels.
    for(let z=0;z<=span;z++)for(let x=0;x<=span;x++)
      heightGrid[z*heightStride+x]=elevation(ox+x,oz+z);
    contactWork.heightSamples+=heightGrid.length;
    const step=span/size;
    for(let z=0;z<size;z++)for(let x=0;x<size;x++){
      const i=z*size+x,k=i*4,a=(x+.5)*step,b=(z+.5)*step,ix=Math.floor(a),iz=Math.floor(b),
        h=iz*heightStride+ix;
      const y=groundTriangle(heightGrid[h],heightGrid[h+1],heightGrid[h+heightStride],
        heightGrid[h+heightStride+1],a-ix,b-iz);
      pixels[k+1]=Math.round(shaded[i]*255);
      pixels[k+2]=Math.round(saturate((y-groundBase)/64)*255);
      pixels[k+3]=255;
    }
  }
  // Vehicle changes do not regenerate trees, terrain or the canopy texture.
  // Moving vehicles cast real dynamic shadows instead of a lagging decal.
  contact.set(staticContact);contactWork.carBakes++;
  for(const car of cars){
    if(car.x<ox-4||car.x>ox+span+4||car.z<oz-4||car.z>oz+span+4)continue;
    stampContact(contact,size,span,ox,oz,{x:car.x,z:car.z,rx:1,rz:1.55,falloff:.72,strength:.56,rect:true});
  }
  for(let i=0;i<contact.length;i++)pixels[i*4]=Math.round(contact[i]*255);
  texture?.update(pixels);
}
