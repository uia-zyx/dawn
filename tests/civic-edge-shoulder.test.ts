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
import {createChunk,resetWorldChunks} from "../src/engine/world";
import {world} from "../src/engine/state";
import {generate,terrain,elevation,groundCorner,townDistrictAt} from "../src/engine/region";
import {authoredGroundHeight} from "../src/engine/groundSurface";
import {civicEdgeClearance,type CityPlan} from "../src/engine/urbanPlan";
import {attachedWheel,tireSupports,tireRadius} from "../src/config/suspension";
import {suspensionAt} from "../src/engine/vehicleSupport";
import {obstacleAt} from "../src/engine/collision";
import type {Car} from "../src/engine/types";
function start(seed:string,low:boolean){quality.low=low;resetWorldChunks();world.seed=seed;world.episode={step:3};world.cars=[];world.drops=[];generate(seed);}
test('metro shoulder clearance is bounded to the missing neighbouring block, including corners',()=>{
 const plan={kind:'metro',hub:{x:0,z:0},step:50,blocks:{'0,0':{x:25,z:25,use:'courtyard'}}} satisfies Pick<CityPlan,"kind"|"hub"|"step"|"blocks">;
 for(const [x,z,r] of [[-.7,25,.7],[50.3,25,.3],[25,-.2,.2],[25,50.75,.75],[-2,-3,3],[53,55,5]])
  expect(civicEdgeClearance(plan,x,z,12)).toBeCloseTo(r,10);
 expect(civicEdgeClearance(plan,25,25,12)).toBe(Infinity);
 expect(civicEdgeClearance(plan,-12,25,12)).toBe(Infinity);
 expect(civicEdgeClearance(plan,-20,-20,12)).toBe(Infinity);
 expect(civicEdgeClearance({...plan,kind:'town'},-.7,25,12)).toBe(Infinity);
});
test('real metro courtyard edge no longer buries a wheel and shares identical physical Low/High triangles',()=>{
 const fixture={x:200.37,z:160.61,angle:0},results=[];
 for(const low of [false,true]){
  start('dawn',low);const cx=Math.floor(fixture.x/32),cz=Math.floor(fixture.z/32);
  createChunk(cx,cz,true);
  const border=Array.from({length:33},(_,i)=>groundCorner(cx*32+i,cz*32));
  expect(border).toEqual(Array.from({length:33},(_,i)=>authoredGroundHeight(cx*32+i,cz*32)));
  for(let a=cx-1;a<=cx+1;a++)for(let b=cz-1;b<=cz+1;b++)if(a!==cx||b!==cz)createChunk(a,b,true);
  expect(Array.from({length:33},(_,i)=>groundCorner(cx*32+i,cz*32))).toEqual(border);
  // Old actual mesh: natural x200 at 1.192095985m, adjacent courtyard x201 at 0m.
  expect(terrain(200,161).surface).toBeUndefined();
  expect(terrain(201,161).surface).toBe('courtyard');
  expect(groundCorner(200,161)).toBeLessThan(.1);
  expect(groundCorner(201,161)).toBe(0);
  const profile=Array.from({length:13},(_,i)=>groundCorner(195+i,161));
  expect(Math.max(...profile.slice(1).map((h,i)=>Math.abs(h-profile[i])))).toBeLessThan(.4);
  const car=fixture as Car,s=suspensionAt(car),fit={y:s.base+s.average,roll:s.roll,pitch:s.pitch};
  const wheels=tireSupports.map(([side,axle])=>attachedWheel(car,fit,side,axle,0,elevation,0));
  // The actual old chunk buried the front-left tread by .075192947m.
  for(const w of wheels){expect(obstacleAt(w.x,w.z,.5,1)).toBeNull();expect(w.ground+tireRadius-w.y).toBeLessThan(.001);expect(w.grounded).toBe(true);}
  results.push({fit,wheels,profile,border,grid:Array.from({length:1089},(_,i)=>groundCorner(cx*32+Math.floor(i/33),cz*32+i%33))});
 }
 expect(results[0]).toEqual(results[1]);resetWorldChunks();
},120000);
test('actual paved, park, road, water, remote soil and wet town fixtures retain prior heights',()=>{
 start('dawn',false);
 // Recorded from the exact previous production source, before civic grading.
 const samples=[[-1240,-315,0,'courtyard'],[-1256,-323,0,'asphalt'],[-1256,-331,0,'sidewalk'],
  [-1192,-211,.13696066063134804,'park'],[-1240,-115,0,'parkPath'],[-1174,-1043,0,'crossing'],
  [-696,229,0,'plaza'],[-1200,133,0,'promenade'],[-1288,-275,-.8420396732556412,undefined],
  [-1288,-355,1.0938382800280713,undefined],[-1206,-1211,.21406963945746874,undefined]] as const;
 for(const [x,z,h,surface] of samples){const t=terrain(x,z);expect(t.surface).toBe(surface);expect(authoredGroundHeight(x,z,t)).toBeCloseTo(h,10);}
 expect(townDistrictAt(-1206,-1211)?.kind).toBe('town');
 resetWorldChunks();
},120000);
