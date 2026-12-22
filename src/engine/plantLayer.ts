import { EnvironmentSurface } from "./environmentSurface";
import { tintSurface } from "./surfacePalette";
import { grassAtlasSlot, grassBlades } from "./grassTexture";
import { collected } from "./world";
import { grassMark } from "./grassMarks";
import { scaleColor } from "../config/polish";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { Material } from "@babylonjs/core/Materials/material";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { lowPower, scene } from "./render";
import { cell, elevation, terrain } from "./region";
import { crownDesign, type Card } from "./plantDesign";
import { sample, seedKey } from "./scenery";
import type { Chunk } from "./types";
import { world } from "./state";

const tileSize=128, atlasSlots=16;
function makeAtlas() {
  const atlas=new DynamicTexture("seeded-leaves-and-grass", {width:tileSize*atlasSlots,height:tileSize},scene,
    true,Texture.TRILINEAR_SAMPLINGMODE);
  atlas.wrapU=atlas.wrapV=Texture.CLAMP_ADDRESSMODE;
  atlas.hasAlpha=true;
  const ctx=atlas.getContext() as CanvasRenderingContext2D;
  ctx.clearRect(0,0,tileSize*atlasSlots,tileSize);
  const r=(i:number,j=0)=>sample(0x74c776,i,j,3);
  const gray=(n:number)=>`rgb(${n},${n},${n})`;
  const line=(x:number,y:number,a:number,b:number,w:number,shade:number)=>{
    ctx.strokeStyle=gray(shade);ctx.lineWidth=w;ctx.beginPath();
    ctx.moveTo(x,y);ctx.lineTo(a,b);ctx.stroke();
  };
  // Broadleaves: uneven lobes and transparent gaps, with drawn veins.
  ctx.save();
  ctx.beginPath();ctx.rect(2,2,124,124);ctx.clip();
  for(let n=0;n<152;n++) {
    const a=n*2.399963, ripple=1+.13*Math.cos(a*5)+.07*Math.sin(a*9);
    const rr=(11+44*Math.sqrt(r(n,18)))*ripple;
    const x=64+Math.cos(a)*rr,y=64+Math.sin(a)*rr;
    const len=3.1+r(n,35)*5.8, wide=len*(.40+r(n,51)*.23), tone=Math.round(158+r(n,77)*90);
    ctx.save();ctx.translate(x,y);ctx.rotate(a+.7-r(n,9)*1.4);
    ctx.beginPath();ctx.moveTo(-len,0);
    ctx.lineTo(-len*.48,-wide*.4);ctx.lineTo(-len*.25,-wide*.83);
    ctx.lineTo(len*.03,-wide*.61);ctx.lineTo(len*.40,-wide*.57);
    ctx.lineTo(len,0);ctx.lineTo(len*.37,wide*.48);ctx.lineTo(0,wide);
    ctx.lineTo(-len*.38,wide*.62);ctx.closePath();
    ctx.fillStyle=gray(tone);ctx.fill();
    line(-len*.64,0,len*.54,0,.62,Math.min(255,tone+23));
    ctx.restore();
  }
  ctx.restore();
  // Spruce: independent branching sprays of needles, not a solid triangle.
  ctx.save();
  ctx.beginPath();ctx.rect(tileSize+2,2,124,124);ctx.clip();
  ctx.translate(tileSize+64,64);
  for(let ray=0;ray<11;ray++) {
    const a=ray*2*Math.PI/11+.22*r(ray,3), len=43+12*r(ray,5);
    ctx.save();ctx.rotate(a);
    line(-5,0,len,0,3.8,173);
    for(let n=0;n<16;n++) {
      const px=3+n*len/18, size=(1-n/18)*(6+r(n,ray)*13);
      const sh=Math.round(163+r(n+ray*4,2)*78);
      for(const side of [-1,1]) {
        line(px,0,px+size*.72,side*size,1.3+r(n,side)*1.8,sh);
        line(px+1,side*size*.57,px+size*.62,side*size*1.13,1.25,Math.min(255,sh+15));
      }
    }
    ctx.restore();
  }
  ctx.restore();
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
      gradient.addColorStop(0,gray(light-42));
      gradient.addColorStop(.57,gray(light));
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
  atlas.update(false);return atlas;
}
const material=new StandardMaterial("plants-cutout",scene);
new EnvironmentSurface(material,"plant",lowPower);
material.diffuseTexture=makeAtlas();
material.transparencyMode=Material.MATERIAL_ALPHATEST;
material.useAlphaFromDiffuseTexture=true;
material.alphaCutOff=.36;
material.backFaceCulling=false;
material.twoSidedLighting=true;
material.specularColor=Color3.Black();
material.ambientColor=new Color3(.13,.13,.13);
material.emissiveColor=new Color3(.020,.020,.020);
material.maxSimultaneousLights=4;

interface Layer { grass:Card[]; edit:number; built:number; crownCount:number; mesh?:Mesh; }
const layers=new WeakMap<Chunk,Layer>();
function getLayer(c:Chunk) {
  let layer=layers.get(c);
  if(!layer){layer={grass:[],edit:0,built:-1,crownCount:-1};layers.set(c,layer);}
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
  l.built=l.edit;
  l.crownCount=crowns.length;
  const pos:number[]=[], uv:number[]=[], normals:number[]=[], colors:number[]=[], indices:number[]=[], attributes:number[]=[];
  const seed=seedKey(world.seed);
  const card=(p:Card)=>{
    const a=Math.sin(p.rotation), b=Math.cos(p.rotation);
    const u=p.width*.5,v=p.height*.5;
    const up=Math.sin(p.tilt)*v, along=Math.cos(p.tilt)*v;
    const i=pos.length/3, edge=2/tileSize, sheet=1/atlasSlots;
    const texture=grassAtlasSlot(p.tile,seed,p.x,p.z);
    for(const [sx,sy] of [[-1,-1],[1,-1],[1,1],[-1,1]]) {
      pos.push(p.x+sx*u*b-sy*along*a,p.y+sy*up,p.z+sx*u*a+sy*along*b);
      uv.push((texture+(sx<0?edge:1-edge))*sheet,sy>0?edge:1-edge);
      const grass=p.tile>=2, standing=p.tile===2||p.tile===3||p.tile===8, crown=p.tile<2;
      const tint=tintSurface(p.tint,standing?(sy<0?.84:1.04):1);
      colors.push(((tint>>16)&255)/255,((tint>>8)&255)/255,(tint&255)/255,1);
      attributes.push(Number(grass),standing?(sy<0?0:Math.min(1,p.height*.65)):crown?.25:0,
        Number(grass&&!standing),0);
      const ny=Math.max(.35,Math.cos(p.tilt)),side=Math.sin(p.tilt)*.30;
      normals.push(-a*side,ny,b*side);
    }
    indices.push(i,i+1,i+2,i,i+2,i+3);
  };
  for(const p of l.grass) {
    const current=grassMark(collected,cell(p.x,p.z));
    if(current==="ash")continue;
    if(current==="flat"&&(p.tile===2||p.tile===3||p.tile===8)) {
      card({...p,y:p.y-p.height*.31,tilt:.19,width:p.width*1.08,tint:scaleColor(p.tint,.80)});
    } else card(current==="flat" ? {...p,tint:scaleColor(p.tint,.89)} : p);
  }
  for(const o of crowns) {
    const t=terrain(o.x,o.z);
    const tree=crownDesign(seed,o.x,o.z,elevation(o.x,o.z),o.type==="pine",t.wet,lowPower);
    for(const p of tree.cards) card(p);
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
export function plantVisibility(c:Chunk,visible:boolean) { layers.get(c)?.mesh?.setEnabled(visible); }
export function disposePlants(c:Chunk) { layers.get(c)?.mesh?.dispose();layers.delete(c); }
