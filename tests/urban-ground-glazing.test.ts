import {expect,test,vi} from "vitest";
const quality=vi.hoisted(()=>({low:false}));
vi.mock("../src/engine/render",()=>({camera:{orthoRight:12,orthoTop:10},get lowPower(){return quality.low;},VoxelBatch:class{mesh={setEnabled(){}};matrices={};capacity=6500;count=0;offset=0;boxes:unknown[][]=[];begin(){this.count=0;this.boxes=[];}box(...args:unknown[]){this.count++;this.boxes.push(args);}end(){}dispose(){}}}));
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
import {chunks,resetWorldChunks,createChunk,rebuildChunk,generatedCars,damage,destroyed,collected} from "../src/engine/world";
import {world} from "../src/engine/state";
import {generate,excavated} from "../src/engine/region";


import {inferSurface,materialResponse,surfaceSpecs} from "../src/config/pbrSurfaces";
import {writeFileSync} from "node:fs";
test('actual authored city material audit',()=>{
 world.seed='dawn';world.cars=[];world.drops=[];world.episode={step:3};world.floor=1;world.elapsed=9;
 const results=[];const modes=[];
 for(const low of [false,true]){
 quality.low=low;resetWorldChunks();generatedCars.clear();damage.clear();destroyed.clear();collected.clear();excavated.clear();generate('dawn');
 for(let i=-8;i<=-1;i++)for(let j=-5;j<=-1;j++)createChunk(i,j,true);
 let windows=0,panes=0,wrongBefore=0,correct=0;const sites=[],shape=[];
 for(const c of chunks.values()){
  if(!c.objects.some(o=>o.facade))continue;
  rebuildChunk(c);const actual=(c.batch as unknown as {boxes:unknown[][]}).boxes;
  for(const p of c.objects){
   if(!p.facade||p.type!=='window')continue;windows++;
   const near=actual.filter(b=>Math.abs(Number(b[0])-p.x)<.001&&Math.abs(Number(b[2])-p.z)<.001&&[1.49,1.84].includes(Number(b[1])));
   expect(near).toHaveLength(2);
   for(const b of near){
    panes++;const family=b[10]??inferSurface(Number(b[6]),Number(b[3]),Number(b[4]),Number(b[5]));
    expect(b[10]).toBe('glass');correct+=Number(family==='glass');
    const old=inferSurface(Number(b[6]),Number(b[3]),Number(b[4]),Number(b[5]));wrongBefore+=Number(old!=='glass');
    expect(old).toBe('concrete');
    for(const wet of [0,1])expect(materialResponse(surfaceSpecs.glass,wet,0,.03).roughness).toBeLessThan(materialResponse(surfaceSpecs[old],wet,0,.03).roughness);
    shape.push(b.slice(0,7));
   }
   if(sites.length<14)sites.push({x:p.x,z:p.z,w:p.w,d:p.d,style:p.facade.style,near});
  }
 }
 expect({windows,panes,wrongBefore,correct}).toEqual({windows:161,panes:322,wrongBefore:322,correct:322});
 results.push({low,windows,panes,wrongBefore,correct,sites});modes.push(shape);
 }
 expect(modes[0]).toEqual(modes[1]);
 if(process.env.DAWN_GLASS_OUTPUT)writeFileSync(process.env.DAWN_GLASS_OUTPUT,JSON.stringify(results,null,2));resetWorldChunks();
},180000);
