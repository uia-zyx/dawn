import {expect,test,vi} from "vitest";
const quality=vi.hoisted(()=>({low:false}));
vi.mock("../src/engine/render",()=>({camera:{orthoRight:12,orthoTop:10},get lowPower(){return quality.low;},VoxelBatch:class{mesh={setEnabled(){}};matrices={};capacity=6500;count=0;offset=0;boxes:unknown[][]=[];begin(){this.count=0;this.boxes=[];}box(...args:unknown[]){this.count++;this.boxes.push(args);}end(){}dispose(){}}}));
vi.mock("../src/engine/landscape",()=>({landscape:()=>{},syncStoneMeshes:()=>{}}));
vi.mock("../src/engine/water",()=>({surface:()=>{}}));
vi.mock("../src/engine/plantLayer",()=>({disposePlants:()=>{},plantVisibility:()=>{},rebuildPlants:()=>{},refreshGrass:()=>{}}));
vi.mock("../src/engine/doorView",()=>({drawDoorFrame:()=>{}}));
vi.mock("../src/systems/vehicles",()=>({createCar:()=>({})}));
vi.mock("../src/systems/cityLife",()=>({cityDrivers:[]}));
vi.mock("../src/systems/search",()=>({collect:()=>{}}));
vi.mock("../src/systems/hud",()=>({notify:()=>{}}));
vi.mock("../src/systems/particles",()=>({burst:()=>{}}));
vi.mock("../src/systems/audio",()=>({sound:()=>{}}));
import {resetWorldChunks,generatedCars,damage,destroyed,collected} from "../src/engine/world";
import {world} from "../src/engine/state";
import {generate,excavated,terrain,atBuilding,expandAround} from "../src/engine/region";


vi.mock("../src/systems/input",()=>({keys:{}}));
vi.mock("../src/systems/save",()=>({save:()=>{}}));
import {startBrush,updateBrushes,restoreGrassRecovery} from "../src/systems/grassAction";
import {brushLife,brushLimit} from "../src/config/brushSpread";
import {nearestFireLight} from "../src/config/fireLightSource";
import {dist} from "../src/engine/math";
import {writeFileSync} from "node:fs";
test('actual game fire front lighting audit',()=>{
 world.seed='dawn';world.cars=[];world.drops=[];world.episode=null;world.floor=1;world.elapsed=0;world.front=0;world.groundWetness=0;world.weatherIndex=0;
 resetWorldChunks();generatedCars.clear();damage.clear();destroyed.clear();collected.clear();excavated.clear();generate('dawn');expandAround({x:-880,z:-1060});
 const dry=(x:number,z:number)=>{const t=terrain(x,z);return t.edge>5&&!t.wet&&!t.surface&&t.road>7&&t.h<8&&!atBuilding({x,z},1.6);};
 let pick;
 for(let x=-961.5;x<-780&&!pick;x+=32)for(let z=-1144.5;z<-945;z++)if([-4,-2,0,2,4,6].every(dx=>[-4,0,4].every(dz=>dry(x+dx,z+dz)))){pick={x,z};break;}
 expect(pick).toBeTruthy();const f:typeof world.fires[number]={...pick!,until:4.5,brush:true,cells:[],nextSpread:.72};
 restoreGrassRecovery(0,[]);world.fires=[f];expect(startBrush(f)).toBe(true);
 let max=0,caseData,wrong=0,parity=0;
 for(let i=0;i<80&&f.until>world.elapsed;i++){
  world.elapsed+=.73;updateBrushes();
  const active=f.cells!.filter(c=>world.elapsed-c.born<brushLife);
  for(const c of active){
   const d=Math.hypot(c.x-f.x,c.z-f.z);max=Math.max(max,d);if(d<17){
    // Within the old origin cull, selection remains identical (including
    // order on ties). The helper must never invent a gameplay flame.
    const expected=active.reduce<typeof active[number]|undefined>((a,b)=>!a||dist(b,c)<dist(a,c)?b:a,undefined);
    expect(nearestFireLight(f,c,world.elapsed)).toEqual(expected);parity++;
    continue;
   }
   const player={x:f.x+(c.x-f.x)/d*33,z:f.z+(c.z-f.z)/d*33};
   const near=active.reduce((a,b)=>Math.hypot(a.x-player.x,a.z-player.z)<=Math.hypot(b.x-player.x,b.z-player.z)?a:b);
   const distance=Math.hypot(near.x-player.x,near.z-player.z);
   if(distance<18){expect(dist(player,f)).toBeGreaterThanOrEqual(32);const chosen=nearestFireLight(f,player,world.elapsed);expect(chosen).toBeDefined();expect(dist(chosen!,player)).toBeCloseTo(distance,10);wrong++;if(!caseData||distance<caseData.distance)caseData={player,near,distance,originDistance:Math.hypot(player.x-f.x,player.z-f.z),elapsed:world.elapsed,fire:JSON.parse(JSON.stringify(f)),collected:[...collected]};}
  }
 }
 expect({max,wrong}).toEqual({max:24,wrong:930});expect(parity).toBeGreaterThan(1000);expect(caseData?.distance).toBe(9);
 if(process.env.DAWN_FIRE_PROOF)writeFileSync(process.env.DAWN_FIRE_PROOF,JSON.stringify({max,wrong,parity,caseData},null,2));resetWorldChunks();
},180000);

test('ordinary campfire range and bounded field culling remain unchanged',()=>{
 const f={x:0,z:0,until:20};
 expect(nearestFireLight(f,{x:17.99,z:0},5)).toEqual(f);
 expect(nearestFireLight(f,{x:18,z:0},5)).toBeUndefined();
 expect(nearestFireLight({...f,start:6},{x:0,z:0},5)).toBeUndefined();
 expect(nearestFireLight(f,{x:0,z:0},20)).toBeUndefined();
 const cells=Array.from({length:brushLimit},(_,i)=>({x:i%34,z:Math.floor(i/34),born:1}));
 const field={...f,cells};
 expect(nearestFireLight(field,{x:1000,z:0},2)).toBeUndefined();
 expect(nearestFireLight(field,{x:33,z:0},5)).toBeUndefined();
 expect(nearestFireLight(field,{x:33,z:0},4.99)).toEqual(cells[33]);
 expect(nearestFireLight({...field,cells:[]},{x:0,z:0},2)).toMatchObject(f);
});
