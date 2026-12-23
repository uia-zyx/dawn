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
import {chunks,createChunk,resetWorldChunks,generatedCars,damage,destroyed,collected} from "../src/engine/world";
import {world} from "../src/engine/state";
import {generate,shore,atBuilding,elevation} from "../src/engine/region";
import {obstacleAt} from "../src/engine/collision";
import {episodeMap,planEpisode} from "../src/engine/episodeLayout";
import {registerDoor,doorSide,doorStyle} from "../src/engine/doorState";
import type {Point} from "../src/engine/types";
test('office objective reachability after opening doors, real generated chunks',()=>{
 const result=[];
 for(const seed of ['dawn','winter','Лесогорск','signal','office-5']){
  quality.low=true;resetWorldChunks();generatedCars.clear();damage.clear();destroyed.clear();collected.clear();world.seed=seed;world.cars=[];world.drops=[];world.episode={step:0,morning:false};world.floor=1;world.lift=0;world.elapsed=10;world.openDoors.clear();generate(seed);planEpisode(seed);
  for(const [index,g] of episodeMap!.office.stops.entries()){
   resetWorldChunks(); const cx=Math.floor(g.x/32),cz=Math.floor(g.z/32);for(let x=cx-1;x<=cx+1;x++)for(let z=cz-1;z<=cz+1;z++)createChunk(x,z,true);
   for(const chunk of chunks.values())for(const o of chunk.objects)if(o.type==='door'){const side=doorSide(o),style=doorStyle(o);world.openDoors.add(o.id);registerDoor(o,side,style);}
   const site=atBuilding(g),step=.38,extent=18,span=Math.ceil(extent/step),seen=new Set<string>(),queue:Point[]=[];
   const clear=(x:number,z:number)=>!obstacleAt(x,z,.43,1)&&shore(x,z)>0;
   const add=(i:number,j:number)=>{const key=i+','+j;if(seen.has(key)||Math.abs(i)>span||Math.abs(j)>span)return;seen.add(key);const x=g.x+i*step,z=g.z+j*step;if(clear(x,z))queue.push({x:i,z:j});};
   // Start on the exterior ring around goal, permit only actual walkable points.
   for(let i=-span;i<=span;i++)for(const j of [-span,span])add(i,j);
   for(let j=-span+1;j<span;j++)for(const i of [-span,span])add(i,j);
   let found=false;for(let n=0;n<queue.length;n++){const q=queue[n],x=g.x+q.x*step,z=g.z+q.z*step;if(Math.hypot(x-g.x,z-g.z)<=2.8&&(!g.interior||atBuilding({x,z})===site)){found=true;break;}for(const [dx,dz] of [[-1,0],[1,0],[0,-1],[0,1]]){const nx=x+dx*step,nz=z+dz*step;if(Math.abs(elevation(nx,nz)-elevation(x,z))<1.6)add(q.x+dx,q.z+dz);}}
   result.push({seed,index,interior:g.interior,site:!!site,clearAtGoal:clear(g.x,g.z),found,xy:[g.x,g.z]});
  }
 }
 console.log('OFFICE_REACH',JSON.stringify({goals:result.length,clear:result.filter(r=>r.clearAtGoal).length,reachable:result.filter(r=>r.found).length,failed:result.filter(r=>!r.clearAtGoal||!r.found)}));expect(result).toHaveLength(45);expect(result.every(r=>r.found&&r.clearAtGoal)).toBe(true);
},240000);
