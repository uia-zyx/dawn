import {expect,test} from "vitest";
import {atBuilding,generate,shore,terrain,urbanDistricts} from "../src/engine/region";
import {infillWalls,isInfillBuilding,visibleInfill} from "../src/engine/urbanInfill";
import {writeFileSync} from "node:fs";

test("infill occupies spare city blocks without intruding into old lots, dry roads or park paths",()=>{
 const seeds=["dawn","winter","north","Аврора"], output=[];
 for(const seed of seeds){
  const start=performance.now();
  generate(seed);
  const out=[...urbanDistricts.values()].filter(d=>d.kind==="metro").map(d=>{
   const available=Object.keys(d.blocks).filter(k=>!d.blocks[k].park);
   const blocks=new Set(d.lots.map(p=>Math.floor((p.x-d.hub.x)/d.step)+","+Math.floor((p.z-d.hub.z)/d.step)));
   const mass=d.infill?.filter(p=>isInfillBuilding(p.kind)&&[-p.w*.49,0,p.w*.49].every(dx=>[-p.d*.49,0,p.d*.49]
     .every(dz=>!atBuilding({x:p.x+dx,z:p.z+dz},.95))))??[];
   for(const p of mass){
     expect(d.blocks[p.block]?.park).toBeUndefined();
     expect(terrain(p.x,p.z).street).toBeGreaterThan(6.6);
     expect(shore(p.x,p.z)).toBeGreaterThan(2.1);
     const panels=infillWalls(p);
     expect(panels.some(q=>q.type==="door"&&Math.abs(q.z-p.z)>p.d*.4)).toBe(true);
     expect(panels.every(q=>q.w<=2.5&&q.d<=2.5)).toBe(true);
   }
   expect(visibleInfill(d.infill??[],d.hub,14).length).toBeLessThanOrEqual(14);
   expect(visibleInfill(d.infill??[],d.hub,27).length).toBeLessThanOrEqual(27);
   return {id:d.id,base:d.lots.length,available:available.length,occupied:blocks.size,
    newOccupied:new Set([...blocks,...mass.map(p=>p.block)]).size,shells:mass.length,
    public:d.infill?.filter(p=>!isInfillBuilding(p.kind)).length,area:Math.round(mass.reduce((n,p)=>n+p.w*p.d,0)),
    shots:mass.filter(p=>Math.abs(p.x)<280&&Math.abs(p.z)<230).slice(0,40).map(p=>({...p,loc:{x:p.x,z:p.z+p.front*(p.d*.5+4.4)},s:shore(p.x,p.z),road:terrain(p.x,p.z).street}))};
  });
  const built=out.reduce((t,p)=>t+p.shells,0);
  expect(built).toBeGreaterThan(105);
  expect(out.reduce((t,p)=>t+p.newOccupied-p.occupied,0)).toBeGreaterThan(55);
  expect(out.reduce((t,p)=>t+p.area,0)).toBeGreaterThan(5000);
  output.push({seed,ms:performance.now()-start,out});
 }
 if(process.env.DAWN_DENSITY_FIXTURE)writeFileSync(process.env.DAWN_DENSITY_FIXTURE,JSON.stringify(output));
},20000);
