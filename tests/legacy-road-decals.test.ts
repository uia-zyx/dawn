import {expect,test,vi} from "vitest";
const quality=vi.hoisted(()=>({low:false}));
vi.mock("../src/engine/render",()=>({camera:{orthoRight:12,orthoTop:10},scene:{},get lowPower(){return quality.low;},VoxelBatch:class{constructor(){throw Error("unexpected voxel rebuild");}}}));
vi.mock("../src/engine/environmentSurface",()=>({EnvironmentSurface:class{}}));
vi.mock("../src/engine/wetTerrain",()=>({WetTerrain:class{}}));
vi.mock("@babylonjs/core/Materials/PBR/pbrMaterial",()=>({PBRMaterial:class{}}));
vi.mock("@babylonjs/core/Meshes/mesh",()=>({Mesh:class{attributes:Record<string,number[]>={};setVerticesData(k:string,v:number[]){this.attributes[k]=v;} dispose(){}}}));
vi.mock("@babylonjs/core/Meshes/mesh.vertexData",()=>({VertexData:class{static ComputeNormals(p:number[],_i:number[],n:number[]){for(let i=0;i<p.length;i+=3)n.push(0,1,0);}positions:number[]=[];indices:number[]=[];colors:number[]=[];applyToMesh(mesh:any){mesh.geometry={positions:this.positions,indices:this.indices,colors:this.colors};}}}));
vi.mock("../src/engine/water",()=>({surface:()=>{throw Error("unexpected water rebuild");}}));
vi.mock("../src/engine/plantLayer",()=>({disposePlants:()=>{},plantVisibility:()=>{},rebuildPlants:()=>{},refreshGrass:()=>{},supplyGrass:()=>{}}));
vi.mock("../src/engine/doorView",()=>({drawDoorFrame:()=>{}}));
vi.mock("../src/systems/vehicles",()=>({createCar:()=>({})}));
vi.mock("../src/systems/cityLife",()=>({cityDrivers:[]}));
vi.mock("../src/systems/search",()=>({collect:()=>{}}));
vi.mock("../src/systems/hud",()=>({notify:()=>{}}));
vi.mock("../src/systems/particles",()=>({burst:()=>{}}));
vi.mock("../src/systems/audio",()=>({sound:()=>{}}));
import {chunks,createChunk,resetWorldChunks,generatedCars,damage,destroyed,collected} from "../src/engine/world";
import {world} from "../src/engine/state";
import {generate,elevation,legacyRoadPaint,roadDistance,cell,excavated} from "../src/engine/region";
import {landscape} from "../src/engine/landscape";
import {citySurface} from "../src/engine/urbanMaterials";
import {drapeLegacyRoadDecal} from "../src/engine/roadCutGrid";
import {legacyBridgeCells} from "../src/engine/legacyBridgeVisual";
import type {RoadDecal} from "../src/engine/types";
import {writeFileSync} from "node:fs";
const footprint=(m:RoadDecal)=>{const a=Math.sin(m.angle),b=Math.cos(m.angle);return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>({x:m.x+u*m.width*.5*b+v*m.length*.5*a,z:m.z-u*m.width*.5*a+v*m.length*.5*b}));};
const polygonArea=(p:{x:number;z:number}[])=>Math.abs(p.slice(1,-1).reduce((sum,a,i)=>sum+(a.x-p[0].x)*(p[i+2].z-p[0].z)-(a.z-p[0].z)*(p[i+2].x-p[0].x),0))*.5;
test('legacy road paint follows path tangents and actual terrain triangles independently of quality',()=>{
 world.seed='dawn';world.cars=[];world.drops=[];world.episode={step:3};world.floor=1;world.elapsed=9;
 const snapshots=[];const stats=[];
 for(const low of [false,true]){
  quality.low=low;resetWorldChunks();generatedCars.clear();damage.clear();destroyed.clear();collected.clear();generate('dawn');
  for(let i=-38;i<=-36;i++)for(let j=26;j<=28;j++)createChunk(i,j,true);
  const actual=[];let paint=0,wear=0,triangles=0,maxClearanceError=0,legacyPoints=0,seams=0,seamError=0;
  for(const [a,b] of [[-37,27],[-36,27],[-37,28],[-36,28]]){
   const c=chunks.get(a+','+b)!;landscape(c);
   expect(c.ground.every(g=>g[6]!==0xdac483&&g[6]!==0x303039)).toBe(true);
   const mesh=c.land as unknown as {geometry:{positions:number[];indices:number[];colors:number[]},attributes:Record<string,number[]>};
   const {positions:p,indices:idx,colors}=mesh.geometry,m=mesh.attributes.dawnSurface;
   const marks=legacyRoadPaint(c.x0,c.z0,c.x0+32,c.z0+32);
   const seen=new Set(marks);expect(seen.size).toBe(marks.length);
   for(const mark of marks){
    expect(roadDistance(mark.x,mark.z)).toBeLessThan(1e-8);expect(mark.length).toBe(2.2);expect(mark.width).toBe(.17);
    legacyPoints++;
    if(mark.x>c.x0+.01&&mark.x<c.x0+32-.01&&mark.z>c.z0+.01&&mark.z<c.z0+32-.01){
      const p=footprint(mark);if(p.some(q=>q.x<c.x0||q.x>c.x0+32||q.z<c.z0||q.z>c.z0+32)){
        let whole=0,parts=0;
        drapeLegacyRoadDecal(p,{x0:c.x0-32,z0:c.z0-32,x1:c.x0+64,z1:c.z0+64},new Map(),q=>whole+=polygonArea(q));
        for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)drapeLegacyRoadDecal(p,{x0:c.x0+i*32,z0:c.z0+j*32,x1:c.x0+(i+1)*32,z1:c.z0+(j+1)*32},new Map(),q=>parts+=polygonArea(q));
        seamError=Math.max(seamError,Math.abs(whole-parts),Math.abs(whole-mark.width*mark.length));seams++;
      }
    }
   }
   const types=new Set<number>();
   for(let i=0;i<p.length/3;i++){
    const isPaint=m[i*4+1]===citySurface.paint&&m[i*4+2]===1;
    const isWear=m[i*4+1]===citySurface.asphalt&&m[i*4+2]===1&&Math.abs(colors[i*4]-0x30/255)<1e-8&&Math.abs(colors[i*4+1]-0x30/255)<1e-8&&Math.abs(colors[i*4+2]-0x39/255)<1e-8;
    if(!isPaint&&!isWear)continue;
    const x=p[i*3],y=p[i*3+1],z=p[i*3+2],clearance=y-(elevation(x,z)-.025),expected=isPaint?.014:.009;
    maxClearanceError=Math.max(maxClearanceError,Math.abs(clearance-expected));
    expect(Math.abs(clearance-expected)).toBeLessThan(1e-8);expect(x).toBeGreaterThanOrEqual(c.x0-1e-8);expect(x).toBeLessThanOrEqual(c.x0+32+1e-8);
    expect(z).toBeGreaterThanOrEqual(c.z0-1e-8);expect(z).toBeLessThanOrEqual(c.z0+32+1e-8);
    types.add(i);if(isPaint)paint++;else wear++;
    actual.push([x,y,z,expected]);
   }
   for(let i=0;i<idx.length;i+=3)if(types.has(idx[i])&&types.has(idx[i+1])&&types.has(idx[i+2])){
    const a=idx[i]*3,b=idx[i+1]*3,c=idx[i+2]*3;
    const x=(p[a]+p[b]+p[c])/3,y=(p[a+1]+p[b+1]+p[c+1])/3,z=(p[a+2]+p[b+2]+p[c+2])/3;
    const expected=m[idx[i]*4+1]===citySurface.paint?.014:.009;
    expect(Math.abs(y-(elevation(x,z)-.025)-expected)).toBeLessThan(1e-8);triangles++;
   }
  }
  snapshots.push(actual);stats.push({low,paint,wear,triangles,legacyPoints,seams,seamError,maxClearanceError});
  expect(paint).toBeGreaterThan(30);expect(wear).toBeGreaterThan(100);expect(seams).toBeGreaterThan(0);expect(seamError).toBeLessThan(1e-8);
 }
 expect(snapshots[0]).toEqual(snapshots[1]);
 if(process.env.DAWN_ROAD_AUDIT_OUTPUT)writeFileSync(process.env.DAWN_ROAD_AUDIT_OUTPUT,JSON.stringify(stats,null,2));resetWorldChunks();
},180000);


test('scarred decal clips to the same quarter-metre terrain triangles with no lost area',()=>{
 const mask=new Map([["-1,0",new Float32Array(25)],["0,0",new Float32Array(25)]]);
 const mark={x:0,z:.5,width:.17,length:1.72,angle:Math.PI*.42,color:0xdac483,paint:true};
 const poly=footprint(mark);let area=0,faces=0;
 drapeLegacyRoadDecal(poly,{x0:-2,z0:0,x1:2,z1:1},mask,(points,x,z)=>{
  const n=mask.has(x+','+z)?4:1;const minX=Math.min(...points.map(p=>p.x)),minZ=Math.min(...points.map(p=>p.z));
  const a=x+Math.min(n-1,Math.floor((minX-x)*n+1e-8))/n,b=z+Math.min(n-1,Math.floor((minZ-z)*n+1e-8))/n;
  const sides=points.map(p=>p.x+p.z-a-b-1/n);
  expect(Math.max(...points.map(p=>p.x))).toBeLessThanOrEqual(a+1/n+1e-8);
  expect(Math.max(...points.map(p=>p.z))).toBeLessThanOrEqual(b+1/n+1e-8);
  expect(sides.every(v=>v>=-1e-8)||sides.every(v=>v<=1e-8)).toBe(true);
  area+=polygonArea(points);faces++;
 });
 expect(faces).toBeGreaterThan(10);expect(area).toBeCloseTo(mark.width*mark.length,10);
});

test('actual legacy bridge route paint follows the deck top and never covers an excavation',()=>{
 world.seed='dawn';world.cars=[];world.drops=[];world.episode={step:3};world.floor=1;world.elapsed=9;
 quality.low=false;resetWorldChunks();generatedCars.clear();damage.clear();destroyed.clear();collected.clear();generate('dawn');
 const cx=Math.floor(-1001.41279/32),cz=Math.floor(-763/32);
 for(let i=cx-1;i<=cx+1;i++)for(let j=cz-1;j<=cz+1;j++)createChunk(i,j,true);
 let paint=0,triangles=0,holeChecks=0;
 for(const c of chunks.values()){
  const deck=legacyBridgeCells(c.ground);if(!deck.length)continue;
  landscape(c);const mesh=c.land as unknown as {geometry:{positions:number[];indices:number[]},attributes:Record<string,number[]>};
  const {positions:p,indices:idx}=mesh.geometry,m=mesh.attributes.dawnSurface,bridge=new Set<number>();
  const owns=(x:number,z:number)=>deck.some(a=>a.style!==0&&Math.abs(a.x-x)<=.5+1e-8&&Math.abs(a.z-z)<=.5+1e-8);
  for(let i=0;i<p.length/3;i++)if(m[i*4+1]===citySurface.paint&&m[i*4+2]===1&&Math.abs(p[i*3+1]-.094)<1e-8){
   expect(owns(p[i*3],p[i*3+2])).toBe(true);bridge.add(i);paint++;
  }
  let holeAt:{x:number;z:number}|undefined;
  for(let i=0;i<idx.length;i+=3)if(bridge.has(idx[i])&&bridge.has(idx[i+1])&&bridge.has(idx[i+2])){
   const a=idx[i]*3,b=idx[i+1]*3,d=idx[i+2]*3,x=(p[a]+p[b]+p[d])/3,z=(p[a+2]+p[b+2]+p[d+2])/3;
   expect(owns(x,z)).toBe(true);triangles++;if(!holeAt)holeAt={x:Math.floor(x),z:Math.floor(z)};
  }
  if(holeAt){
   const {x,z}=holeAt,id=cell(x,z);
   // Select an actual deck interior under paint rather than a boundary-only
   // vertex. Marking must not remain within the opened cell after rebuild.
   const hole=deck.find(a=>cell(a.x,a.z)===id);if(!hole)continue;holeChecks++;
   excavated.set(id,1);try{landscape(c);const newMesh=c.land as unknown as typeof mesh,q=newMesh.geometry.positions,n=newMesh.attributes.dawnSurface;
    for(let i=0;i<q.length/3;i++)if(n[i*4+1]===citySurface.paint&&n[i*4+2]===1&&Math.abs(q[i*3+1]-.094)<1e-8)
     expect(q[i*3]>x+1e-8&&q[i*3]<x+1-1e-8&&q[i*3+2]>z+1e-8&&q[i*3+2]<z+1-1e-8).toBe(false);
   }finally{excavated.delete(id);}
  }
 }
 expect(paint).toBeGreaterThan(30);expect(triangles).toBeGreaterThan(15);expect(holeChecks).toBeGreaterThan(0);
 if(process.env.DAWN_BRIDGE_PAINT_OUTPUT)writeFileSync(process.env.DAWN_BRIDGE_PAINT_OUTPUT,JSON.stringify({paint,triangles,holeChecks}));resetWorldChunks();
},180000);
