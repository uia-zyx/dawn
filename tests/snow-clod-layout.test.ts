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
import {terrain,elevation,groundCorner,sites,campClearing} from "../src/engine/region";
import {habitat} from "../src/engine/biomes";
import {vegetationCover} from "../src/engine/surfacePalette";
import {winterSurface} from "../src/config/surfaceWinter";
import {groundWinterMask} from "../src/engine/groundProfile";
import {sample,seedKey} from "../src/engine/scenery";
test("actual alpine micro-relief snow masks",()=>{
 world.seed='dawn';world.cars=[];world.drops=[];world.episode=null;generate('dawn');
 const seed=seedKey(world.seed),x=368242,z=-42026,cx=Math.floor(x/32),cz=Math.floor(z/32);
 for(let a=cx-1;a<=cx+1;a++)for(let b=cz-1;b<=cz+1;b++)createChunk(a,b,true);
 const report=[];
 for(const c of chunks.values()){
  const plots=sites.filter(s=>Math.max(Math.abs(s.x-c.x0-16),Math.abs(s.z-c.z0-16))<Math.max(48,s.compound?s.radius+22:0));
  // Same ground winter attribute layout that landscape() uploads.
  const winterVertices:number[]=[];
  for(let i=0;i<=32;i++)for(let j=0;j<=32;j++){
   const a=c.x0+i,b=c.z0+j,t=c.corners[i*33+j]??terrain(a,b);
   winterVertices.push(...winterSurface(groundCorner(a,b),t.snowline,!!t.massif),0);
  }
  let n=0,snow=0,snowDirt=0,snowPebble=0,partial=0,near=[];
  for(let i=1;i<31&&n<38;i+=2)for(let j=1;j<31&&n<38;j+=2){
   const a=c.x0+i,b=c.z0+j,t=c.groundSamples[i*32+j];
   if(t.edge<.55||t.road<4.2||t.campPath||t.surface&&t.surface!=="park"||campClearing(a,b)||plots.some(p=>Math.max(Math.abs(a-p.x),Math.abs(b-p.z))<p.radius+1.6))continue;
   const cover=vegetationCover(t,habitat(t)),roll=sample(seed,a,b,11941);
   if(roll<.79+cover*.12)continue;
   const px=a+.25+.5*sample(seed,a,b,11942),pz=b+.25+.5*sample(seed,a,b,11943);
   const base=elevation(px,pz)-.025;
   const winter=groundWinterMask(winterVertices,i*33+j,px-a,pz-b);
   const pebble=sample(seed,a,b,11945)>.48;
   n++;
   if(winter[0]>.75){snow++;if(pebble)snowPebble++;else snowDirt++;}
   if(winter[0]>.05&&winter[0]<=.75)partial++;
   if(Math.hypot(px-x,pz-z)<14&&winter[0]>.05)near.push({x:px,z:pz,base,winter,pebble});
  }
  report.push({chunk:c.key,n,snow,snowPebble,snowDirt,partial,near});
 }
 console.log("SNOW_CLOD_AUDIT",JSON.stringify({seed:'dawn',player:{x,z,ground:terrain(x,z),height:elevation(x,z)},report}));
 expect(report.length).toBe(9);
 expect(report.reduce((a,b)=>a+b.snow,0)).toBeGreaterThan(50);
 expect(report.reduce((a,b)=>a+b.snowDirt,0)).toBeGreaterThan(20);
 expect(report.reduce((a,b)=>a+b.near.length,0)).toBeGreaterThan(5);
 resetWorldChunks();
},120000);
