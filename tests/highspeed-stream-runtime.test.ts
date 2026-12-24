import {expect,test,vi} from "vitest";
const quality=vi.hoisted(()=>({low:false}));
vi.mock("../src/engine/render",()=>({camera:{orthoRight:12,orthoTop:10},get lowPower(){return quality.low;},VoxelBatch:class{mesh={setEnabled(){}};matrices={};capacity=6500;count=0;offset=0;begin(){this.count=0;}box(){this.count++;}end(){}dispose(){}}}));
vi.mock("../src/engine/landscape",()=>({landscape:()=>{},syncStoneMeshes:()=>{}}));
vi.mock("../src/engine/water",()=>({surface:()=>{}}));
vi.mock("../src/engine/plantLayer",()=>({disposePlants:()=>{},plantVisibility:()=>{},rebuildPlants:()=>{}}));
vi.mock("../src/engine/doorView",()=>({drawDoorFrame:()=>{}}));
vi.mock("../src/systems/vehicles",()=>({createCar:()=>({})}));
vi.mock("../src/systems/cityLife",()=>({cityDrivers:[]}));
vi.mock("../src/systems/search",()=>({collect:()=>{}}));
vi.mock("../src/systems/hud",()=>({notify:()=>{}}));
vi.mock("../src/systems/particles",()=>({burst:()=>{}}));
vi.mock("../src/systems/audio",()=>({sound:()=>{}}));
import {chunks,resetWorldChunks,updateWorld,worldStreamStats,generatedCars,damage,destroyed,collected} from "../src/engine/world";
import {world} from "../src/engine/state";
import {generate} from "../src/engine/region";
import type {Car} from "../src/engine/types";
function route(x:number,z:number,vx:number,vz:number,dt:number,frames:number){
 resetWorldChunks();generatedCars.clear();damage.clear();destroyed.clear();collected.clear();world.seed='dawn';world.cars=[];world.drops=[];world.episode={step:3};generate('dawn');
 world.player.x=x;world.player.z=z;world.player.car={x,z,vx,vz,style:'sedan'} as Car;world.elapsed=10;updateWorld();
 const rows=[];let cx=Math.floor(x/32),cz=Math.floor(z/32),old=worldStreamStats();
 for(let f=0;f<frames;f++){
  // Match fixed physics substeps, then a stressed display frame. No real
  // driving/physics timing claim: a deterministic scheduling workload.
  for(let i=0;i<Math.round(dt*60);i++){
   world.player.x+=vx/60;world.player.z+=vz/60;world.elapsed+=1/60;
   world.player.car.x=world.player.x;world.player.car.z=world.player.z;
   const a=Math.floor(world.player.x/32),b=Math.floor(world.player.z/32);
   if(a!==cx||b!==cz){updateWorld(false,false,true);cx=a;cz=b;}
  }
  updateWorld(dt<.045,true,false);
  const stats=worldStreamStats();rows.push({f,x:world.player.x,z:world.player.z,chunks:chunks.size,mandatory:Array.from(chunks.values()).filter(c=>Math.abs(c.x0/32-cx)<=1&&Math.abs(c.z0/32-cz)<=1).length,
   collision:stats.collisionLoads-old.collisionLoads,urgent:stats.urgentPaints-old.urgentPaints,speculative:stats.speculativeLoads-old.speculativeLoads,optional:stats.optionalPaints-old.optionalPaints});old=stats;
 }
 const stats=worldStreamStats();world.player.car=null;resetWorldChunks();return {x,z,vx,vz,dt,frames,stats,rows};
}
test('real generated chunk scheduling prepares more collision rings at stressed display cadences without visual starvation',()=>{
 const scenarios=[route(2.1,2.1,16,16,.2,48),route(-870,-1011,16,16,.2,48),route(-870,-1011,22,0,.2,48),route(-870,-1011,16,16,.1,80),route(-870,-1011,5,0,.2,48),route(-870,-1011,16,16,1/30,180)];
 const oldForced=[9,16,4,1,0,0],maxForced=[7,13,3,1,0,0],oldUrgent=[1,0,0,0,0,0];
 for(let i=0;i<scenarios.length;i++){
  const r=scenarios[i];
  expect(r.stats.collisionLoads).toBeLessThanOrEqual(maxForced[i]);
  expect(r.stats.urgentPaints).toBeLessThanOrEqual(oldUrgent[i]);
  expect(r.rows.every(f=>f.mandatory===9&&f.chunks<=15&&f.speculative+f.optional<=1)).toBe(true);
 }
 expect(scenarios.reduce((n,r)=>n+r.stats.collisionLoads,0)).toBeLessThan(oldForced.reduce((a,b)=>a+b));
 // This is a fixed coordinate scheduler workload with stub GPU resources,
 // not a real drive or a wall-clock performance benchmark.
},240000);
