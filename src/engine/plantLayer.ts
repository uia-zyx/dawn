import {aoGridSide,bakeGrassAo,grassAoDensity,foliageVisibility,packCardAO} from "../config/groundOcclusion";
import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture";
import { foliageTransmissionAtlas } from "../config/subsurfaceProfiles";
import { cardNormal } from "../config/vegetationLighting";
import { foliagePigment } from "../config/artDirection";
import {rutAt} from "./ruts";
import {tireTrackAt,tireTrackDepth} from "./tireTracks";
import {roadCutAt} from "./roadCutGrid";
import {authoredGroundHeight} from "./groundSurface";
import {drapeGroundCard,standingRootOffsets,vegetationGroundSampler} from "./groundDrape";
import { EnvironmentSurface } from "./environmentSurface";
import { tintSurface } from "./surfacePalette";
import { grassAtlasSlot, grassBlades } from "./grassTexture";
import { drawForestAtlas, stemMesh, woodSides } from "./forestArt";
import { collected } from "./world";
import { grassMark } from "./grassMarks";
import { scaleColor } from "../config/polish";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { subsurfaceMaterial } from "./subsurfaceMaterials";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { lowPower, scene } from "./render";
import { cell, elevation, terrain, groundCorner, heights } from "./region";
import { crownDesign, type Card } from "./plantDesign";
import { sample, seedKey } from "./scenery";
import type { Chunk } from "./types";
import { groundLeaves, leafBudget, leafSource } from "./leafDesign";
import { habitat } from "./biomes";
import { world } from "./state";

const tileSize=128, atlasSlots=16;
function makeAtlas() {
  const atlas=new DynamicTexture("seeded-leaves-and-grass", {width:tileSize*atlasSlots,height:tileSize},scene,
    true,Texture.TRILINEAR_SAMPLINGMODE);
  atlas.wrapU=atlas.wrapV=Texture.CLAMP_ADDRESSMODE;
  atlas.hasAlpha=true;
  atlas.anisotropicFilteringLevel=4;
  const ctx=atlas.getContext() as CanvasRenderingContext2D;
  ctx.clearRect(0,0,tileSize*atlasSlots,tileSize);
  const r=(i:number,j=0)=>sample(0x74c776,i,j,3);
  const gray=(tone:number)=>{const n=foliagePigment(tone);return `rgb(${n},${n},${n})`;};
  const line=(x:number,y:number,a:number,b:number,w:number,shade:number)=>{
    ctx.strokeStyle=gray(shade);ctx.lineWidth=w;ctx.beginPath();
    ctx.moveTo(x,y);ctx.lineTo(a,b);ctx.stroke();
  };
  drawForestAtlas(ctx,tileSize);
  // Rich grass and seed heads/crop share the same packed texture.
  for(const tile of [3]) {
    ctx.save();ctx.translate(tile*tileSize,0);
    for(let i=0;i<(tile===2?49:29);i++) {
      const x=29+r(i,tile+30)*70, y=113+r(i,92)*7, xt=13+r(i+21,tile)*102;
      const tip=11+r(i+17,42)*73, thickness=2.1+r(i,13)*3.8;
      const fill=ctx.createLinearGradient(0,y,0,tip);
      fill.addColorStop(0,gray(116+Math.round(r(i,93)*33)));
      fill.addColorStop(.58,gray(185+Math.round(r(i,99)*43)));
      fill.addColorStop(1,gray(235+Math.round(r(i,22)*20)));
      ctx.fillStyle=fill;ctx.beginPath();ctx.moveTo(x-thickness,y);
      ctx.quadraticCurveTo(x+(xt-x)*.24,tip+20,xt,tip);
      ctx.quadraticCurveTo(x+(xt-x)*.68,tip+19,x+thickness,y);
      ctx.closePath();ctx.fill();
      if(tile===3&&i%2===0) {
        for(let j=0;j<5;j++) {
          const vy=tip+3+j*2.6;const vx=xt+(x-xt)*j*.025;
          line(vx,vy,vx+(j%2?4:-4),vy-3.1,2.1,224+j*5);
        }
      }
    }
    ctx.restore();
  }
  // Slot 2 is standing grass. Slots 4/6 and 5/7 are two variants
  // of meadow and marsh ground cover; the blades are generated locally.
  for(const tile of [2,4,5,6,7]) {
    const upright=tile===2;
    ctx.save();ctx.translate(tile*tileSize,0);
    ctx.beginPath();ctx.rect(2,2,124,124);ctx.clip();
    for(const blade of grassBlades(0x71a44a+tile*151,upright,tile===5||tile===7)){
      const {x,y,length,width,bend,angle,light}=blade;
      ctx.save();ctx.translate(x,y);ctx.rotate(angle);
      const gradient=ctx.createLinearGradient(0,3,bend,-length);
      gradient.addColorStop(0,gray(light-(upright?42:25)));
      gradient.addColorStop(.57,gray(light+(upright?0:7)));
      gradient.addColorStop(1,gray(Math.min(255,light+23)));
      ctx.fillStyle=gradient;
      ctx.beginPath();ctx.moveTo(-width,3);
      ctx.bezierCurveTo(-width*.94,-length*.42,bend*.20-width*.48,-length*.74,bend,-length);
      ctx.bezierCurveTo(bend*.51+width*.22,-length*.76,width*.94,-length*.40,width,3);
      ctx.closePath();ctx.fill();
      ctx.strokeStyle=gray(Math.min(255,light+17));ctx.lineWidth=.50;
      ctx.beginPath();ctx.moveTo(-width*.12,-length*.2);
      ctx.quadraticCurveTo(bend*.12-width*.17,-length*.58,bend*.70,-length*.83);
      ctx.stroke();ctx.restore();
    }
    ctx.restore();
  }
  // Wildflowers: textured petals and a fine bent stem, not little cubes.
  ctx.save();ctx.translate(8*tileSize,0);
  for(let i=0;i<5;i++){
    const x=22+i*21,y=112,h=36+r(i,116)*52,tip=x+(r(i,122)-.5)*22;
    line(x,y,tip,y-h,1.8,170);
    ctx.strokeStyle=gray(187);ctx.lineWidth=2.3;ctx.beginPath();
    ctx.moveTo(x,y-14);ctx.quadraticCurveTo(x-9,y-27,x-19,y-31);ctx.stroke();
    ctx.moveTo(x,y-25);ctx.quadraticCurveTo(x+10,y-35,x+17,y-38);ctx.stroke();
    for(let n=0;n<6;n++){
      const a=n*Math.PI/3,px=tip+Math.cos(a)*4.3,py=y-h+Math.sin(a)*4.3;
      ctx.fillStyle=gray(240);ctx.beginPath();ctx.ellipse(px,py,3.8,2.4,a,0,Math.PI*2);ctx.fill();
    }
    ctx.fillStyle=gray(177);ctx.beginPath();ctx.arc(tip,y-h,2.9,0,Math.PI*2);ctx.fill();
  }
  ctx.restore();
  atlas.update(false);
  // One shared optical mask, not a texture per plant or chunk. The mobile
  // profile keeps the small semantic 16-texel mask.
  const thickness=lowPower?undefined:RawTexture.CreateRGBATexture(
    foliageTransmissionAtlas(ctx.getImageData(0,0,tileSize*atlasSlots,tileSize).data,
      tileSize*atlasSlots,tileSize,tileSize),tileSize*atlasSlots,tileSize,scene,
      true,false,Texture.TRILINEAR_SAMPLINGMODE);
  return {atlas,thickness};

}
const {atlas,thickness}=makeAtlas();
export const plantMaterial=subsurfaceMaterial(scene,"foliage",lowPower,false,thickness);
const material=plantMaterial;
new EnvironmentSurface(material,"plant",lowPower);
material.albedoTexture=atlas;
material.useAlphaFromAlbedoTexture=true;
material.alphaCutOff=.32;

interface Layer { grass:Card[]; edit:number; built:number; crownCount:number; litter:Omit<Card,"y">[]; mesh?:Mesh; }
const layers=new WeakMap<Chunk,Layer>();
// Reused only during synchronous chunk mesh rebuilds, never per draw.
const aoScratch=new Float32Array(aoGridSide*aoGridSide);
function getLayer(c:Chunk) {
  let layer=layers.get(c);
  if(!layer){layer={grass:[],edit:0,built:-1,crownCount:-1,litter:[]};layers.set(c,layer);}
  return layer;
}
export function supplyGrass(c:Chunk,cards:Card[]) {
  const l=getLayer(c);
  l.grass=cards;l.edit++;
}
export function refreshGrass(c:Chunk){getLayer(c).edit++;rebuildPlants(c);}
export function rebuildPlants(c:Chunk) {
  const l=getLayer(c);
  const crowns=c.objects.filter(p => p.hp>0 && (p.type==="pine"||p.type==="tree"));
  if(l.built===l.edit&&l.crownCount===crowns.length) return;
  const recache=l.crownCount!==crowns.length;
  l.built=l.edit;
  l.crownCount=crowns.length;
  const litter:Omit<Card,"y">[]=[];
  const pos:number[]=[], uv:number[]=[], normals:number[]=[], colors:number[]=[], indices:number[]=[], attributes:number[]=[];
  const seed=seedKey(world.seed);
  const ground=vegetationGroundSampler((x,z)=>groundCorner(x,z,heights.has(cell(x,z))?0:authoredGroundHeight(x,z)),
    (x,z)=>roadCutAt(x,z)+tireTrackDepth(x,z),c);
  const card=(p:Card,density=0)=>{
    const a=Math.sin(p.rotation), b=Math.cos(p.rotation);
    const u=p.width*.5,v=p.height*.5;
    const up=Math.sin(p.tilt)*v, along=Math.cos(p.tilt)*v;
    const i=pos.length/3, edge=2/tileSize, sheet=1/atlasSlots;
    const texture=p.variant??grassAtlasSlot(p.tile,seed,p.x,p.z);
    const crown=p.tile<2, groundCover=p.tile>=2;
    // Mirrored foliage cards share the same atlas and GPU buffer, but
    // adjacent standing tufts no longer repeat the identical silhouette.
    const flip=sample(seed,p.x,p.z,929)>.5?-1:1;
    const standing=p.tile===2||p.tile===3||p.tile===8||p.tile===11;
    const curved=crown, segmented=standing&&!lowPower,
      corners: Array<[number,number]>=curved?[[-1,-1],[1,-1],[1,1],[-1,1],[0,0]]:
        segmented?[[-1,-1],[1,-1],[1,1],[-1,1],[-1,0],[1,0]]:[[-1,-1],[1,-1],[1,1],[-1,1]];
    const drape=p.drape!==undefined&&!standing&&!curved?drapeGroundCard(p,ground):undefined;
    // Normal rooted grass, seed heads and flowers follow the slope at
    // both sides. Flattened tread cards and raised fern art are unchanged.
    const rootOffsets=(p.tile===2||p.tile===3||p.tile===8)&&p.tilt>.5?standingRootOffsets(p,ground):undefined;
    const lean=segmented?(sample(seed,p.x,p.z,921)-.5)*.30*p.height:0;
    const rootNormal=curved?undefined:cardNormal(p.rotation,p.tilt,standing,-1);
    const middleNormal=standing&&segmented?cardNormal(p.rotation,p.tilt,true,0):rootNormal;
    const tipNormal=standing?cardNormal(p.rotation,p.tilt,true,1):rootNormal;
    const rootAO=packCardAO(foliageVisibility(p.tile,p.tilt,0,density));
    const tipAO=standing||curved?packCardAO(foliageVisibility(p.tile,p.tilt,1,density)):rootAO;
    const midAO=segmented||curved?packCardAO(foliageVisibility(p.tile,p.tilt,.5,density,curved)):rootAO;
    for(let ci=0;ci<corners.length;ci++) {
      const [sx,sy]=corners[ci];
      const dome=curved&&sx===0?(p.lift??0):0;
      // Curved standing tufts have a real middle row, tapered tops and
      // anchored roots. The same alpha texture covers the folded surface.
      const rise=(sy+1)*.5,bend=segmented?rise*rise*lean:0;
      const width=segmented?1-.12*rise:1;
      if(drape)pos.push(...drape.vertices[ci]);
      else pos.push(p.x+sx*u*b*width-(sy*along+bend)*a,p.y+sy*up+dome+(rootOffsets?.[sx<0?0:1]??0),p.z+sx*u*a*width+(sy*along+bend)*b);
      uv.push((texture+.5+sx*flip*(.5-edge))*sheet,.5-sy*(.5-edge));
      const tint=tintSurface(p.tint,standing?(sy<0?.96:1.00):crown?(sx===0?1.045:.94+sy*.025):1);
      colors.push(((tint>>16)&255)/255,((tint>>8)&255)/255,(tint&255)/255,1);
      attributes.push(Number(groundCover&&p.tile!==12&&p.tile!==15),standing?rise*Math.min(1,p.height*.65):crown?.25:0,
        Number(groundCover&&!standing),sy<0?rootAO:sy>0?tipAO:midAO);
      if(drape){
        const n=drape.normal;normals.push(n.x,n.y,n.z);
      }else if(curved){
        const slope=.31*Math.sin(p.tilt),nx=-a*slope+sx*b*.29-sy*a*.22,nz=b*slope+sx*a*.29+sy*b*.22;
        const len=Math.hypot(nx,.87,nz);
        normals.push(nx/len,.87/len,nz/len);
      }else{
        const n=(sy<0?rootNormal:sy>0?tipNormal:middleNormal)!;
        normals.push(n.x,n.y,n.z);
      }
    }
    if(curved)indices.push(i,i+1,i+4,i+1,i+2,i+4,i+2,i+3,i+4,i+3,i,i+4);
    else if(segmented)indices.push(i,i+1,i+5,i,i+5,i+4,i+4,i+5,i+2,i+4,i+2,i+3);
    else indices.push(i,i+1,i+2,i,i+2,i+3);
  };
  const accepted:Card[]=[];
  for(const p of l.grass) {
    const current=grassMark(collected,cell(p.x,p.z));
    const [depth,wear,road]=tireTrackAt(p.x,p.z);
    if(current==="ash"||!road&&wear>.22||rutAt(p.x,p.z)>.065)continue;
    if(p.tilt<.22&&p.width>.55&&[[-.34,0],[.34,0],[0,-.34],[0,.34]].some(([x,z])=>{
      const [,wear,road]=tireTrackAt(p.x+x,p.z+z);return !road&&wear>.15;
    }))continue;
    if(!road&&wear>.055){
      const standing=p.tile===2||p.tile===3||p.tile===8||p.tile===11;
      // Compress standing vegetation and shrink the carpet in the tread;
      // the exposed soil is rendered by the actual terrain mesh below.
      accepted.push({...p,y:p.y-depth-(standing?p.height*.29:0),tilt:standing?.15:p.tilt,
        width:p.width*(1-wear*.55),tint:scaleColor(p.tint,1-wear*.8)});
      continue;
    }
    if(current==="flat"&&(p.tile===2||p.tile===3||p.tile===8||p.tile===11)) {
      accepted.push({...p,y:p.y-p.height*.31,tilt:.19,width:p.width*1.08,tint:scaleColor(p.tint,.80)});
    } else accepted.push(current==="flat" ? {...p,tint:scaleColor(p.tint,.89)} : p);
  }
  bakeGrassAo(accepted,c.x0,c.z0,aoScratch);
  for(const p of accepted)card(p,grassAoDensity(aoScratch,p.x,p.z,c.x0,c.z0));
  for(const o of crowns) {
    const t=terrain(o.x,o.z);
    const tree=crownDesign(seed,o.x,o.z,elevation(o.x,o.z),o.type==="pine",t.wet,lowPower);
    for(const p of tree.cards)card(p);
    if(recache&&o.type==="tree"){
      const source=leafSource(seed,o.x,o.z,0,tree.height,tree.radius,t.wet);
      for(const brush of groundLeaves(source,lowPower)){
        const i=Math.floor(brush.x-c.x0),j=Math.floor(brush.z-c.z0);
        if(i<0||j<0||i>31||j>31)continue;
        const ground=c.groundSamples[i*32+j];
        if(!ground||ground.edge<0||habitat(ground)==="snow")continue;
        litter.push(brush);
      }
    }
    for(const part of tree.stems){
      const shape=stemMesh(part,woodSides(lowPower)),index=pos.length/3;
      for(let i=0;i<shape.pos.length;i++)pos.push(shape.pos[i]);
      for(let i=0;i<shape.normals.length;i++)normals.push(shape.normals[i]);
      for(let i=0;i<shape.uv.length;i+=2){
        uv.push((part.tile+shape.uv[i])/atlasSlots,shape.uv[i+1]);
        attributes.push(0,0,0,0);
        const tint=tintSurface(part.tint,shape.uv[i+1]>.6?.83:1);
        colors.push(((tint>>16)&255)/255,((tint>>8)&255)/255,(tint&255)/255,1);
      }
      for(const n of shape.indices)indices.push(index+n);
    }
  }
  if(recache){
    const limit=lowPower?leafBudget.groundLow:leafBudget.ground;
    l.litter=litter.length>limit?litter.sort((a,b)=>sample(seed,a.x,a.z,866)-sample(seed,b.x,b.z,866)).slice(0,limit):litter;
  }
  for(const p of l.litter){
    const mark=grassMark(collected,cell(p.x,p.z));
    if(mark==="ash")continue;
    card({...p,y:elevation(p.x,p.z)+(p.tile===15?.050:.068),drape:p.tile===15?.075:.093,
      tint:scaleColor(p.tint,mark==="flat"?.69:.79)},grassAoDensity(aoScratch,p.x,p.z,c.x0,c.z0));
  }
  if(!indices.length){l.mesh?.dispose();l.mesh=undefined;return;}
  const mesh=l.mesh??(l.mesh=new Mesh("textured-vegetation:"+c.key,scene));
  const data=new VertexData();
  data.positions=pos;data.normals=normals;data.uvs=uv;data.colors=colors;data.indices=indices;
  data.applyToMesh(mesh,true);
  mesh.setVerticesData("dawnSurface",attributes,false,4);
  mesh.material=material;
  mesh.isPickable=false;
  mesh.receiveShadows=true;
}
export function plantShadowMesh(c:Chunk){return layers.get(c)?.mesh;}
export function plantVisibility(c:Chunk,visible:boolean) { layers.get(c)?.mesh?.setEnabled(visible); }
export function disposePlants(c:Chunk) { layers.get(c)?.mesh?.dispose();layers.delete(c); }
