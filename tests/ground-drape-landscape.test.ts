import {expect,test,vi} from "vitest";
const quality=vi.hoisted(()=>({low:false,cards:new Map<string,import("../src/engine/plantDesign").Card[]>()}));
vi.mock("../src/engine/render",()=>({camera:{orthoRight:12,orthoTop:10},scene:{},get lowPower(){return quality.low;},VoxelBatch:class{constructor(){throw Error("unexpected voxel rebuild");}}}));
vi.mock("../src/engine/environmentSurface",()=>({EnvironmentSurface:class{}}));
vi.mock("../src/engine/wetTerrain",()=>({WetTerrain:class{}}));
vi.mock("@babylonjs/core/Materials/PBR/pbrMaterial",()=>({PBRMaterial:class{}}));
vi.mock("@babylonjs/core/Meshes/mesh",()=>({Mesh:class{setVerticesData(){} dispose(){}}}));
vi.mock("@babylonjs/core/Meshes/mesh.vertexData",()=>({VertexData:class{static ComputeNormals(p:number[],_i:number[],n:number[]){for(let i=0;i<p.length;i+=3)n.push(0,1,0);}applyToMesh(){}}}));
vi.mock("../src/engine/water",()=>({surface:()=>{throw Error("unexpected water rebuild");}}));
vi.mock("../src/engine/plantLayer",()=>({disposePlants:()=>{},plantVisibility:()=>{},rebuildPlants:()=>{},refreshGrass:()=>{},supplyGrass:(c:import("../src/engine/types").Chunk,cards:import("../src/engine/plantDesign").Card[])=>quality.cards.set(c.key,cards)}));
vi.mock("../src/engine/doorView",()=>({drawDoorFrame:()=>{}}));
vi.mock("../src/systems/vehicles",()=>({createCar:()=>({})}));
vi.mock("../src/systems/cityLife",()=>({cityDrivers:[]}));
vi.mock("../src/systems/search",()=>({collect:()=>{}}));
vi.mock("../src/systems/hud",()=>({notify:()=>{}}));
vi.mock("../src/systems/particles",()=>({burst:()=>{}}));
vi.mock("../src/systems/audio",()=>({sound:()=>{}}));
import {chunks,createChunk,resetWorldChunks,generatedCars,damage,destroyed,collected} from "../src/engine/world";
import {world} from "../src/engine/state";
import {generate,elevation,groundCorner,heights,cell} from "../src/engine/region";
import {landscape} from "../src/engine/landscape";
import {plantTile} from "../src/engine/plantDesign";
import {terrain} from "../src/engine/region";
import {habitat} from "../src/engine/biomes";
import {drapeGroundCard,vegetationGroundSampler} from "../src/engine/groundDrape";
import {authoredGroundHeight} from "../src/engine/groundSurface";
import {roadCutAt} from "../src/engine/roadCutGrid";
import {tireTrackDepth} from "../src/engine/tireTracks";
test('actual forest turf cards retain budgets and drape corners over real ground',()=>{
 world.seed='dawn';world.cars=[];world.drops=[];world.episode=null;world.floor=1;world.elapsed=9;resetWorldChunks();generatedCars.clear();damage.clear();destroyed.clear();collected.clear();generate('dawn');
 const x=-870,z=-1084,cx=Math.floor(x/32),cz=Math.floor(z/32);
 for(const low of [false,true]){quality.low=low;resetWorldChunks();quality.cards.clear();
  for(let i=cx-1;i<=cx+1;i++)for(let j=cz-1;j<=cz+1;j++)createChunk(i,j,true);
  landscape(chunks.get(cx+','+cz)!);
  const cards=quality.cards.get(cx+','+cz)!.filter(p=>{const t=terrain(p.x,p.z);return !t.surface&&habitat(t)!=='snow'&&habitat(t)!=='rock'&&(p.tile===plantTile.meadow||p.tile===plantTile.marsh);});
  expect(cards.length).toBe(low?478:513);
  let cornerReads=0;const sampler=()=>vegetationGroundSampler((x,z)=>{cornerReads++;return groundCorner(x,z,heights.has(cell(x,z))?0:authoredGroundHeight(x,z));},(x,z)=>roadCutAt(x,z)+tireTrackDepth(x,z),{x0:cx*32,z0:cz*32});
  const ground=sampler();let oldClips=0,oldFloats=0,newClips=0,newFloats=0,maxOld=0,maxNew=0,insideOld=0,insideNew=0,insideOldFloat=0,insideNewFloat=0,n=0;
  for(const p of cards){
   expect(p.drape).toBe(.065);
   const i=Math.floor(p.x),j=Math.floor(p.z),a=p.x-i,b=p.z-j;
   const oldY=((groundCorner(i,j)-.025)*(1-a)+(groundCorner(i+1,j)-.025)*a)*(1-b)+((groundCorner(i,j+1)-.025)*(1-a)+(groundCorner(i+1,j+1)-.025)*a)*b+.065;
   const old:number[][]=[]; // native corner order below
   const sin=Math.sin(p.rotation),cos=Math.cos(p.rotation),u=p.width*.5,v=p.height*.5,up=Math.sin(p.tilt)*v,along=Math.cos(p.tilt)*v;
   for(const [sx,sy] of [[-1,-1],[1,-1],[1,1],[-1,1]])old.push([p.x+sx*u*cos-sy*along*sin,oldY+sy*up,p.z+sx*u*sin+sy*along*cos]);
   const drape=drapeGroundCard(p,ground),next=drape.vertices;
   expect(next).toHaveLength(4);expect(drape.normal.y).toBeGreaterThan(0);expect(Math.hypot(drape.normal.x,drape.normal.y,drape.normal.z)).toBeCloseTo(1,10);
   for(let k=0;k<4;k++){
    const [x,y,z]=old[k],delta=y-ground(x,z),g=next[k][1]-ground(x,z);
    expect(next[k][0]).toBe(x);expect(next[k][2]).toBe(z);expect(Math.abs(ground(x,z)-(elevation(x,z)-.025))).toBeLessThan(1e-12);
    oldClips+=Number(delta<-.025);oldFloats+=Number(delta>.12);newClips+=Number(g<-.025);newFloats+=Number(g>.12);maxOld=Math.max(maxOld,Math.abs(delta));maxNew=Math.max(maxNew,Math.abs(g));
   }
   for(const u of [.25,.5,.75])for(const v of [.25,.5,.75]){
    const interp=(vtx:number[][],q:number)=>u>=v?vtx[0][q]+u*(vtx[1][q]-vtx[0][q])+v*(vtx[2][q]-vtx[1][q]):vtx[0][q]+v*(vtx[3][q]-vtx[0][q])+u*(vtx[2][q]-vtx[3][q]);
    const h=ground(interp(old,0),interp(old,2));const before=interp(old,1)-h,after=interp(next,1)-h;insideOld+=Number(before<-.025);insideNew+=Number(after<-.025);insideOldFloat+=Number(before>.12);insideNewFloat+=Number(after>.12);n++;
   }
  }
  const readCount=cornerReads;expect(oldClips).toBeGreaterThan(400);expect(oldFloats).toBeGreaterThan(600);expect(newClips).toBe(0);expect(newFloats).toBe(0);expect(maxNew).toBeLessThan(.11);expect(insideNew).toBeLessThan(insideOld);expect(insideNewFloat).toBeLessThan(insideOldFloat);
  console.log('GRASS_DRAPE',JSON.stringify({low,cards:cards.length,corners:cards.length*4,oldClips,oldFloats,newClips,newFloats,maxOld,maxNew,interior:n,insideOld,insideNew,insideOldFloat,insideNewFloat,cornerReads:readCount}));
  if(process.env.DAWN_DRAPE_BENCH){const t=[];for(let run=0;run<8;run++){const ground=sampler();let sum=0;const start=performance.now();for(const p of cards)sum+=drapeGroundCard(p,ground).normal.y;t.push(performance.now()-start);expect(sum).toBeGreaterThan(0);}console.log('DRAPE_BENCH',JSON.stringify({low,cards:cards.length,ms:t}));}
 }
 resetWorldChunks();
},180000);
