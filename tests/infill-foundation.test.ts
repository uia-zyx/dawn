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
import {presentInfill,createChunk,resetWorldChunks} from "../src/engine/world";
import {world} from "../src/engine/state";
import {generate,urbanDistricts,terrain,elevation,sites,groundCorner} from "../src/engine/region";
import {authoredGroundHeight,infillFoundationPlots} from "../src/engine/groundSurface";
import {isInfillBuilding} from "../src/engine/urbanInfill";
function start(seed:string,low=false){
 quality.low=low;resetWorldChunks();world.seed=seed;world.episode={step:1};world.cars=[];world.drops=[];generate(seed);
}
test("four generated cities' building foundations clear the slab at every ground vertex",()=>{
 let count=0,samples=0,oldBad=0;let worstOld=0;
 for(const seed of ["dawn","winter","north","Аврора"]){
  start(seed);
  for(const d of urbanDistricts.values())for(const q of d.infill??[]){
   if(!isInfillBuilding(q.kind)||!presentInfill(q))continue;
   count++;
   let oldMax=-Infinity,newMax=-Infinity;
   const pads=infillFoundationPlots(q.x-q.w*.5-20,q.x+q.w*.5+20,q.z-q.d*.5-20,q.z+q.d*.5+20);
   expect(pads.includes(q)).toBe(true);
   for(let x=Math.ceil(q.x-q.w*.5);x<=Math.floor(q.x+q.w*.5);x++)for(let z=Math.ceil(q.z-q.d*.5);z<=Math.floor(q.z+q.d*.5);z++){
    const t=terrain(x,z),old=authoredGroundHeight(x,z,t,sites,[]),h=authoredGroundHeight(x,z,t,sites,pads);samples++;
    if(h>newMax)newMax=h;if(old>oldMax)oldMax=old;
   }
   if(oldMax>.053)oldBad++;
   worstOld=Math.max(oldMax,worstOld);
   expect(newMax,`${seed} ${q.id} ${q.x},${q.z}`).toBeLessThanOrEqual(.053);
  }
 }
 expect({count,samples,oldBad}).toEqual({count:1986,samples:111969,oldBad:26});
 expect(worstOld).toBeGreaterThan(2.27);
 console.log("INFILL_FOUNDATION",JSON.stringify({count,samples,oldBad,newBad:0,worstOld}));
 resetWorldChunks();
},180000);

test("actual adjacent chunk vertices use the same physical grade at both graphics qualities",()=>{
 // A real dawn peripheral shop: old ground at this vertex was >1 m.
 const x=1020,z=1101,edge=1024,startZ=1088;
 const modes=[];
 for(const low of [false,true]){
  start("dawn",low);
  expect(authoredGroundHeight(x,z,terrain(x,z),sites,[])).toBeGreaterThan(1);
  expect(authoredGroundHeight(x,z)).toBe(0);
  const cx=Math.floor(x/32),cz=Math.floor(z/32);
  createChunk(cx,cz,true);
  expect(elevation(x,z)).toBe(0);
  const border=Array.from({length:33},(_,i)=>groundCorner(edge,startZ+i));
  expect(border).toEqual(Array.from({length:33},(_,i)=>authoredGroundHeight(edge,startZ+i)));
  createChunk(cx+1,cz,true);
  expect(Array.from({length:33},(_,i)=>groundCorner(edge,startZ+i))).toEqual(border);
  const sample=Array.from({length:33*33},(_,i)=>groundCorner(cx*32+Math.floor(i/33),cz*32+i%33));
  modes.push(sample);
 }
 expect(modes[0]).toEqual(modes[1]);
 resetWorldChunks();
},120000);

test("road decks, water and ground beyond a foundation's reach preserve existing elevations",()=>{
 start("dawn");
 let roads=0,water=0,far=0,feather=0;
 // Include the real peripheral shop and nearby unused terrain and street.
 for(let x=970;x<=1060;x++)for(let z=1058;z<=1140;z++){
  const t=terrain(x,z),before=authoredGroundHeight(x,z,t,sites,[]),after=authoredGroundHeight(x,z,t);
  const width=Math.max(12,t.h*2.5)+4;
  const pads=infillFoundationPlots(x-width,x+width,z-width,z+width);
  if(t.road<=3.65){roads++;expect(after).toBe(before);}
  if(t.edge<0){water++;expect(after).toBe(before);}
  if(!pads.length){far++;expect(after).toBe(before);}
  if(pads.length&&before!==after){feather++;expect(Math.abs(after)).toBeLessThanOrEqual(Math.abs(before)+.5);}
 }
 // A coastal sample outside the city exercises the existing water path.
 for(let x=-100;x<=100;x+=4)for(let z=-100;z<=100;z+=4){
  const t=terrain(x,z);if(t.edge>=0)continue;water++;
  expect(authoredGroundHeight(x,z,t)).toBe(authoredGroundHeight(x,z,t,sites,[]));
 }
 expect(roads).toBeGreaterThan(0);expect(water).toBeGreaterThan(0);expect(far).toBeGreaterThan(0);expect(feather).toBeGreaterThan(0);
 resetWorldChunks();
},120000);
