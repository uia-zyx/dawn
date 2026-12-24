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
import {generate,terrain,sites,elevation,groundCorner} from "../src/engine/region";
import {authoredGroundHeight} from "../src/engine/groundSurface";
import {gradeWidth} from "../src/engine/groundProfile";
import {attachedWheel,tireSupports,tireRadius} from "../src/config/suspension";
import {suspensionAt} from "../src/engine/vehicleSupport";
import {obstacleAt} from "../src/engine/collision";
import type {Car} from "../src/engine/types";
function start(seed:string,low:boolean){quality.low=low;resetWorldChunks();world.seed=seed;world.episode={step:3};world.cars=[];world.drops=[];generate(seed);}
const fixture={x:-123.63,z:-175.39,angle:.7853981634};
test('actual runway shoulder no longer buries intact tires; physical border and Low/High unchanged in identity',()=>{
 const results=[];
 for(const low of [false,true]){
  start('dawn',low);const cx=Math.floor(fixture.x/32),cz=Math.floor(fixture.z/32);
  createChunk(cx,cz,true);
  const border=Array.from({length:33},(_,i)=>groundCorner(cx*32,cz*32+i));
  expect(border).toEqual(Array.from({length:33},(_,i)=>authoredGroundHeight(cx*32,cz*32+i)));
  for(let a=cx-1;a<=cx+1;a++)for(let b=cz-1;b<=cz+1;b++)if(a!==cx||b!==cz)createChunk(a,b,true);
  expect(Array.from({length:33},(_,i)=>groundCorner(cx*32,cz*32+i))).toEqual(border);
  const car=fixture as Car,s=suspensionAt(car),fit={y:s.base+s.average,roll:s.roll,pitch:s.pitch};
  const wheels=tireSupports.map(([side,axle])=>attachedWheel(car,fit,side,axle,0,elevation,0));
  // Baseline actual generated mesh at this clear, off-centre wheel position
  // buried one tread by .1572599 m. The fitted tires now contact the grade.
  for(const w of wheels){expect(obstacleAt(w.x,w.z,.5,1)).toBeNull();expect(w.ground+tireRadius-w.y).toBeLessThan(.001);expect(w.grounded).toBe(true);}
  results.push({fit,wheels,border,grid:Array.from({length:1089},(_,i)=>groundCorner(cx*32+Math.floor(i/33),cz*32+i%33))});
 }
 expect(results[0]).toEqual(results[1]);resetWorldChunks();
},120000);

test('all sampled generated runway decks stay flat and their adjacent earth is graded continuously',()=>{
 let decks=0,shoulders=0,far=0,roads=0,waters=0;
 for(const seed of ['dawn','winter','north','Аврора']){
  start(seed,false);const plains=sites.map(p=>p.kind===0?{...p,kind:-1}:p);
  for(const p of sites.filter(p=>p.kind===0)){
   const x0=p.x+14;
   // Stay on the genuine runway center stations and test both shoulders.
   for(const z of [p.z-30,p.z-12,p.z,p.z+12,p.z+30]){
    const center=terrain(x0,z);if(center.edge<=.6)continue;
    for(const x of [x0-3.5,x0,x0+3.5]){const t=terrain(x,z);if(t.edge>.6){decks++;expect(authoredGroundHeight(x,z,t)).toBe(0);}}
    for(const side of [-1,1]){
     let prev=authoredGroundHeight(x0+side*4,z);
     for(let i=1;i<=16;i++){
      const x=x0+side*(4+i*.5),t=terrain(x,z),h=authoredGroundHeight(x,z,t);shoulders++;
      if(t.edge>.6&&t.h<6)expect(Math.abs(h-prev)).toBeLessThan(.9);
      prev=h;
     }
     // Far beyond the widest relevant clearance, or actual water / paved
     // deck, the new shoulder cannot change the prior grade.
     for(const i of [25,40,65]){
      const x=x0+side*(4+i),t=terrain(x,z),ranges=sites.filter(q=>q.kind===0).map(q=>Math.max(Math.abs(x-q.x-14)-4,Math.abs(z-q.z)-35));
      if(ranges.every(r=>r>=gradeWidth(t.h))){far++;expect(authoredGroundHeight(x,z,t)).toBe(authoredGroundHeight(x,z,t,plains));}
      if(t.road<=3.65&&t.edge>=0){roads++;expect(authoredGroundHeight(x,z,t)).toBe(0);}
      if(t.edge<0){waters++;expect(authoredGroundHeight(x,z,t)).toBe(authoredGroundHeight(x,z,t,plains));}
     }
    }
   }
  }
 }
 expect(decks).toBeGreaterThan(30);expect(shoulders).toBeGreaterThan(100);expect(far).toBeGreaterThan(30);expect(roads).toBeGreaterThan(0);expect(waters).toBeGreaterThan(0);
 console.log('RUNWAY_GRADE',JSON.stringify({decks,shoulders,far,roads,waters}));resetWorldChunks();
},120000);
