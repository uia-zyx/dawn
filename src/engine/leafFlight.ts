import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { DynamicQuadBounds } from "./dynamicQuadBounds";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { airborneLeaf, leafBudget, leafSource, leafWind, type LeafSource } from "./leafDesign";
import { plantMaterial } from "./plantLayer";
import { crownSize } from "./plantDesign";
import { lowPower, scene } from "./render";
import { chunks, CHUNK } from "./world";
import { world } from "./state";
import { elevation, terrain } from "./region";
import { seedKey } from "./scenery";
import type { Prop } from "./types";
import { sky } from "./skyState";

const reduced=window.matchMedia("(prefers-reduced-motion: reduce)");
const cap=lowPower?leafBudget.airborneLow:leafBudget.airborne;
const positions=new Float32Array(cap*12), colors=new Float32Array(cap*16);
let mesh:Mesh|undefined,quadBounds:DynamicQuadBounds|undefined;
let trees:Array<LeafSource&{tree:Prop}>=[];
let scan=-100,whichSeed="",oldX=Infinity,oldZ=Infinity;

function meshForLeaves(){
  const m=new Mesh("airborne-leaves",scene);
  const normals=new Float32Array(cap*12), tex=new Float32Array(cap*8),indices=new Uint16Array(cap*6);
  for(let i=0;i<cap;i++){
    const v=i*4;
    for(let n=0;n<4;n++){
      normals[(v+n)*3+1]=1;
      tex[(v+n)*2]=(15+(n===0||n===3?.015625:.984375))/16;
      tex[(v+n)*2+1]=n<2?.984375:.015625;
    }
    indices.set([v,v+1,v+2,v,v+2,v+3],i*6);
  }
  colors.fill(1);
  const data=new VertexData();
  data.positions=positions;data.colors=colors;data.normals=normals;data.uvs=tex;data.indices=indices;
  data.applyToMesh(m,true);
  m.setVerticesData("dawnSurface",new Float32Array(cap*16),false,4);
  m.alwaysSelectAsActiveMesh=true;
  m.isPickable=false;
  m.receiveShadows=true;
  m.material=plantMaterial;
  quadBounds=new DynamicQuadBounds(m);quadBounds.update(positions,0);
  return m;
}
function scanNearby(x:number,z:number){
  const cx=Math.floor(x/CHUNK),cz=Math.floor(z/CHUNK),key=seedKey(world.seed);
  const candidates:{tree:Prop;range:number}[]=[];
  for(let a=cx-2;a<=cx+2;a++)for(let b=cz-2;b<=cz+2;b++){
    const chunk=chunks.get(a+","+b);
    if(!chunk)continue;
    for(const tree of chunk.objects){
      if(tree.type!=="tree"||tree.hp<=0)continue;
      const range=(x-tree.x)**2+(z-tree.z)**2;
      if(range<54**2)candidates.push({tree,range});
    }
  }
  candidates.sort((a,b)=>a.range-b.range);
  return candidates.slice(0,lowPower?22:34).map(({tree})=>{
    const ground=terrain(tree.x,tree.z);
    const y=elevation(tree.x,tree.z);
    const design=crownSize(key,tree.x,tree.z,false,ground.wet);
    return {...leafSource(key,tree.x,tree.z,y,design.height,design.radius,ground.wet),tree};
  });
}
export function hideFallingLeaves(){quadBounds?.update(positions,0);}
export function updateFallingLeaves(){
  if(reduced.matches||sky.snow>.44){
    hideFallingLeaves();
    return;
  }
  const {x,z}=world.player;
  const time=world.elapsed;
  if(whichSeed!==world.seed||time<scan||time-scan>.48||Math.abs(x-oldX)+Math.abs(z-oldZ)>12){
    scan=time; oldX=x; oldZ=z; whichSeed=world.seed;
    trees=scanNearby(x,z);
  }
  const wind=leafWind(time,sky.rain,sky.storm);
  let count=0;
  // Visit all sources once before allowing denser autumn/storm double-shedding.
  for(let slot=0;slot<2;slot++)for(const p of trees){
    if(count===cap)break;
    if(p.tree.hp<=0||(slot&&p.season==="green"&&sky.storm<.35))continue;
    const leaf=airborneLeaf(p,slot,time,wind);
    if(!leaf||leaf.y<elevation(leaf.x,leaf.z)+.08)continue;
    const a=Math.sin(leaf.rotation),b=Math.cos(leaf.rotation);
    const u=leaf.width*.5,v=leaf.height*.5;
    const up=Math.sin(leaf.tilt)*v,across=Math.cos(leaf.tilt)*v;
    const red=((leaf.tint>>16)&255)/255,green=((leaf.tint>>8)&255)/255,blue=(leaf.tint&255)/255;
    for(let i=0;i<4;i++){
      const side=i===0||i===3?-1:1,top=i<2?-1:1;
      const pos=count*12+i*3,color=count*16+i*4;
      positions[pos]=leaf.x+side*u*b-top*across*a;
      positions[pos+1]=leaf.y+top*up;
      positions[pos+2]=leaf.z+side*u*a+top*across*b;
      const light=1.04+.12*top*Math.sin(leaf.rotation);
      colors[color]=Math.min(1,red*light);colors[color+1]=Math.min(1,green*light);colors[color+2]=Math.min(1,blue*light);colors[color+3]=1;
    }
    count++;
  }
  if(!count){hideFallingLeaves();return;}
  const m=mesh??(mesh=meshForLeaves());
  m.updateVerticesData("position",positions,false,false);
  m.updateVerticesData("color",colors,false,false);
  quadBounds!.update(positions,count);
}
