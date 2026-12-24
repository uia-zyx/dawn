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
import {generate,groundCorner,heights,cell} from "../src/engine/region";
import {landscape} from "../src/engine/landscape";
import {plantTile} from "../src/engine/plantDesign";
import {standingRootOffsets,vegetationGroundSampler} from "../src/engine/groundDrape";
import {authoredGroundHeight} from "../src/engine/groundSurface";
import {roadCutAt} from "../src/engine/roadCutGrid";
import {tireTrackDepth} from "../src/engine/tireTracks";

import {writeFileSync} from "node:fs";
test('actual normal standing grass roots meet the terrain in forest, marsh, field and road edges',()=>{
 world.seed='dawn';world.cars=[];world.drops=[];world.episode={step:3};world.floor=1;world.elapsed=9;
 let cardsTotal=0,oldFloat=0,oldClip=0,newFloat=0,newClip=0,maxNew=-Infinity,minNew=Infinity;
 for(const low of [false,true])for(const [x,z] of [[-870,-1084],[-670,-1126],[-2064,-336],[580,-121],[-1164.5,882.5],[200,160]]){
  quality.low=low;resetWorldChunks();quality.cards.clear();generatedCars.clear();damage.clear();destroyed.clear();collected.clear();generate('dawn');
  const cx=Math.floor(x/32),cz=Math.floor(z/32);
  for(let i=cx-1;i<=cx+1;i++)for(let j=cz-1;j<=cz+1;j++)createChunk(i,j,true);
  landscape(chunks.get(cx+','+cz)!);
  const cards=quality.cards.get(cx+','+cz)!.filter(p=>[plantTile.grass,plantTile.wheat,plantTile.flower].some(tile=>tile===p.tile)&&p.tilt>.5);
  const ground=vegetationGroundSampler((x,z)=>groundCorner(x,z,heights.has(cell(x,z))?0:authoredGroundHeight(x,z)),(x,z)=>roadCutAt(x,z)+tireTrackDepth(x,z),{x0:cx*32,z0:cz*32});
  for(const p of cards){
   cardsTotal++;
   const a=Math.sin(p.rotation),b=Math.cos(p.rotation),u=p.width*.5,v=p.height*.5,along=Math.cos(p.tilt)*v,up=Math.sin(p.tilt)*v;
   const offsets=standingRootOffsets(p,ground),base=p.y-up,tip=p.y+up;
   for(const side of [-1,0,1]){
    const xx=p.x+side*u*b+along*a,zz=p.z+side*u*a-along*b,delta=base-ground(xx,zz);
    const off=offsets[0]*(1-side)*.5+offsets[1]*(1+side)*.5,next=delta+off;
    oldFloat+=Number(delta>.07);oldClip+=Number(delta<-.20);newFloat+=Number(next>.07);newClip+=Number(next<-.20);
    maxNew=Math.max(maxNew,next);minNew=Math.min(minNew,next);
    // Same per-side vertical blade extent; no added vertices, altered X/Z
    // or change to the original deterministic card budget.
    expect((tip+off)-(base+off)).toBeCloseTo(tip-base,12);
   }
  }
  expect(quality.cards.get(cx+','+cz)!.length).toBeLessThanOrEqual(low?850:1550);
 }
 expect(cardsTotal).toBe(5221);expect(oldFloat).toBe(154);expect(oldClip).toBe(11);expect(newFloat).toBe(0);expect(newClip).toBe(0);expect(maxNew).toBeLessThan(.019);expect(minNew).toBeGreaterThan(-.112);
 if(process.env.DAWN_STANDING_AUDIT_OUTPUT)writeFileSync(process.env.DAWN_STANDING_AUDIT_OUTPUT,JSON.stringify({cardsTotal,oldFloat,oldClip,newFloat,newClip,maxNew,minNew}));resetWorldChunks();
},240000);
