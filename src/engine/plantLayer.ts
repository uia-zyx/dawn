import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { Material } from "@babylonjs/core/Materials/material";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { lowPower, scene } from "./render";
import { elevation, terrain } from "./region";
import { crownDesign, type Card } from "./plantDesign";
import { sample, seedKey } from "./scenery";
import type { Chunk } from "./types";
import { world } from "./state";

const tileSize=128, atlasSlots=8;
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
  for(let tile=2;tile<=3;tile++) {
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
  // Ground-cover tiles use intertwined grass blades in patch shapes. They
  // are seen from above; the other two grass tiles are upright silhouettes.
  for(let tile=4;tile<=5;tile++){
    ctx.save();ctx.translate(tile*tileSize,0);
    ctx.beginPath();ctx.rect(2,2,124,124);ctx.clip();
    for(let n=0;n<265;n++){
      const a=n*2.39996, roll=r(n,tile+30);
      const rr=(11+47*Math.sqrt(roll))*(1+.14*Math.sin(a*5));
      const x=64+Math.cos(a)*rr,y=64+Math.sin(a)*rr;
      const len=(tile===4?8:11)+r(n,91)*(tile===4?8:12);
      const w=2+r(n,80)*3.3, shade=Math.round(145+r(n,tile+70)*105);
      ctx.save();ctx.translate(x,y);
      ctx.rotate(a*.55+r(n,37)*3.78);
      const lit=ctx.createLinearGradient(0,4,0,-len);
      lit.addColorStop(0,gray(Math.max(100,shade-38)));
      lit.addColorStop(.58,gray(shade));
      lit.addColorStop(1,gray(Math.min(255,shade+18)));
      ctx.fillStyle=lit;ctx.beginPath();
      ctx.moveTo(-w,3);ctx.quadraticCurveTo(-w,-len*.52,2,-len);
      ctx.quadraticCurveTo(1,-len*.53,w,3);ctx.closePath();ctx.fill();
      if(n%7===0)line(0,1,1,-len*.69,.55,Math.min(255,shade+20));
      ctx.restore();
    }
    ctx.restore();
  }
  atlas.update(false);return atlas;
}
const material=new StandardMaterial("plants-cutout",scene);
material.diffuseTexture=makeAtlas();
material.transparencyMode=Material.MATERIAL_ALPHATEST;
material.useAlphaFromDiffuseTexture=true;
material.alphaCutOff=.36;
material.backFaceCulling=false;
material.twoSidedLighting=true;
material.specularColor=Color3.Black();
material.ambientColor=new Color3(.13,.13,.13);
material.emissiveColor=new Color3(.075,.075,.075);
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
export function rebuildPlants(c:Chunk) {
  const l=getLayer(c);
  const crowns=c.objects.filter(p => p.hp>0 && (p.type==="pine"||p.type==="tree"));
  if(l.built===l.edit&&l.crownCount===crowns.length) return;
  l.built=l.edit;
  l.crownCount=crowns.length;
  const pos:number[]=[], uv:number[]=[], normals:number[]=[], colors:number[]=[], indices:number[]=[];
  const card=(p:Card)=>{
    const a=Math.sin(p.rotation), b=Math.cos(p.rotation);
    const u=p.width*.5,v=p.height*.5;
    const up=Math.sin(p.tilt)*v, along=Math.cos(p.tilt)*v;
    const i=pos.length/3, edge=2/tileSize, sheet=1/atlasSlots;
    for(const [sx,sy] of [[-1,-1],[1,-1],[1,1],[-1,1]]) {
      pos.push(p.x+sx*u*b-sy*along*a,p.y+sy*up,p.z+sx*u*a+sy*along*b);
      uv.push((p.tile+(sx<0?edge:1-edge))*sheet,sy>0?edge:1-edge);
      colors.push(((p.tint>>16)&255)/255,((p.tint>>8)&255)/255,(p.tint&255)/255,1);
      const ny=Math.max(.35,Math.cos(p.tilt)),side=Math.sin(p.tilt)*.30;
      normals.push(-a*side,ny,b*side);
    }
    indices.push(i,i+1,i+2,i,i+2,i+3);
  };
  for(const p of l.grass) card(p);
  const seed=seedKey(world.seed);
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
  mesh.material=material;
  mesh.isPickable=false;
  mesh.receiveShadows=true;
}
export function plantVisibility(c:Chunk,visible:boolean) { layers.get(c)?.mesh?.setEnabled(visible); }
export function disposePlants(c:Chunk) { layers.get(c)?.mesh?.dispose();layers.delete(c); }
