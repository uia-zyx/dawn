import {expect,test,vi} from "vitest";
const quality=vi.hoisted(()=>({low:false}));
vi.mock("../src/engine/render",()=>({camera:{orthoRight:12,orthoTop:10},get lowPower(){return quality.low;},VoxelBatch:class{constructor(){throw Error("unexpected voxel rebuild");}}}));
vi.mock("../src/engine/landscape",()=>({landscape:()=>{throw Error("unexpected landscape rebuild");},syncStoneMeshes:()=>{throw Error("unexpected stone rebuild");}}));
vi.mock("../src/engine/water",()=>({surface:()=>{throw Error("unexpected water rebuild");}}));
vi.mock("../src/engine/plantLayer",()=>({disposePlants:()=>{},plantVisibility:()=>{},rebuildPlants:()=>{throw Error("unexpected plant rebuild");}}));
vi.mock("../src/engine/doorView",()=>({drawDoorFrame:()=>{}}));
vi.mock("../src/systems/vehicles",()=>({createCar:()=>({})}));
vi.mock("../src/systems/cityLife",()=>({cityDrivers:[]}));
vi.mock("../src/systems/search",()=>({collect:()=>{}}));
vi.mock("../src/systems/hud",()=>({notify:()=>{}}));
vi.mock("../src/systems/particles",()=>({burst:()=>{}}));
vi.mock("../src/systems/audio",()=>({sound:()=>{}}));
import {chunks,createChunk,resetWorldChunks,generatedCars,damage,destroyed,collected,newCityObstacles} from "../src/engine/world";
import {world} from "../src/engine/state";
import {generate,shore} from "../src/engine/region";
import {obstacleAt} from "../src/engine/collision";
import {recoverInfillRestore} from "../src/systems/infillRestore";
import type {Car} from "../src/engine/types";
test('real city chunk generation has identical physical geometry in both graphics modes',()=>{
 const coords=Array.from({length:5},(_,i)=>i-3).flatMap(x=>[-1,0,1].map(z=>({x,z})));
 function mode(low:boolean){quality.low=low;resetWorldChunks();generatedCars.clear();damage.clear();destroyed.clear();collected.clear();world.seed='dawn';world.cars=[];world.drops=[];world.episode={step:1};generate('dawn');
  for(const p of coords)createChunk(p.x,p.z,true);
  return Object.fromEntries([...chunks].map(([key,c])=>[key,{objects:c.objects.map(o=>({id:o.id,x:o.x,z:o.z,type:o.type,w:o.w,d:o.d,new:newCityObstacles.has(o)})),ground:c.ground.length}]));}
 const low=mode(true),high=mode(false),summary=Object.keys(high).map(key=>({key,low:low[key].objects.length,high:high[key].objects.length,lowGround:low[key].ground,highGround:high[key].ground,missing:high[key].objects.filter(o=>!low[key].objects.some(p=>p.id===o.id))}));
 expect(summary.every(r=>r.missing.length===0&&r.low===r.high&&r.lowGround<=r.highGround)).toBe(true);
 expect(Object.keys(low).every(k=>JSON.stringify(low[k].objects)===JSON.stringify(high[k].objects))).toBe(true);
 expect(summary.reduce((n,r)=>n+r.low,0)).toBe(669);
 console.log('CITY_QUALITY_LAYOUT',JSON.stringify({chunks:summary.length,lowObjects:summary.reduce((n,r)=>n+r.low,0),highObjects:summary.reduce((n,r)=>n+r.high,0),lowGround:summary.reduce((n,r)=>n+r.lowGround,0),highGround:summary.reduce((n,r)=>n+r.highGround,0)}));
 resetWorldChunks();
},120000);

// The audited old Low world omitted this exact tree. A saved player/car
// occupying that formerly empty point must recover without losing state.
test("legacy Low save inside a newly consistent city obstacle restores safely",()=>{
 quality.low=true;resetWorldChunks();generatedCars.clear();damage.clear();destroyed.clear();collected.clear();world.seed='dawn';world.cars=[];world.drops=[];world.episode={step:1};generate('dawn');
 for(let x=-1;x<=1;x++)for(let z=-2;z<=0;z++)createChunk(x,z,true);
 const target=chunks.get('0,-1')!.objects.find(o=>o.type==='tree'&&Math.abs(o.x-16.37)<.02&&Math.abs(o.z+8.95)<.02)!;
 expect(target).toBeTruthy();expect(newCityObstacles.has(target)).toBe(true);
 world.floor=1;world.lift=0;world.player.car=null;world.player.x=target.x;world.player.z=target.z;
 expect(obstacleAt(target.x,target.z,.43,1)?.id).toBe(target.id);
 expect(recoverInfillRestore()).toBe(true);
 expect(obstacleAt(world.player.x,world.player.z,.43,1)).toBeNull();
 expect(shore(world.player.x,world.player.z)).toBeGreaterThan(.75);
 expect(recoverInfillRestore()).toBe(false);
 const car={style:'sedan',angle:0,x:target.x,z:target.z,fuel:72,hp:123,speed:0,vx:0,vz:0} as Car;
 world.player.car=car;world.player.x=target.x;world.player.z=target.z;
 expect(recoverInfillRestore()).toBe(true);
 expect(car.x).toBe(world.player.x);expect(car.z).toBe(world.player.z);expect(car.fuel).toBe(72);expect(car.hp).toBe(123);
 for(const a of [-1.42,0,1.42])expect(obstacleAt(car.x,car.z+a,.88,1)).toBeNull();
 world.player.car=null;resetWorldChunks();
},120_000);
