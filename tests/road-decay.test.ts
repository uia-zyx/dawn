import {expect,test} from "vitest";
import {generate,shore,terrain,urbanDistricts} from "../src/engine/region";
import {seedKey} from "../src/engine/scenery";
import {streetPatches, type StreetPatch} from "../src/engine/streetSurfaces";
import {chopRoadMark,drawRoadDamage,potholeSeverity} from "../src/engine/roadDecay";
import {writeFileSync} from "node:fs";

test("street erosion varies along dry roads, is deterministic, and avoids bridges",()=>{
  generate("dawn");
  const d=urbanDistricts.get("0,0")!,seed=seedKey("dawn");
  let notches=0,cracks=0,damagePoints=0,scrubs=0,large=0;
  let tank:{x:number;z:number;amount:number}|undefined;
  const shots:{x:number;z:number;areas:number;wet:boolean}[]=[], shoulders:{x:number;z:number}[]=[];
  for(let ix=-7;ix<=3;ix++)for(let iz=-5;iz<=3;iz++){
    const box={x0:ix*32,z0:iz*32,x1:(ix+1)*32,z1:(iz+1)*32};
    const paved=streetPatches(d.streets,box,shore);
    const damage=drawRoadDamage(seed,d,box,paved,shore);
    expect(damage.length).toBeLessThan(280);
    for(const shape of damage){
      if(shape.scrub){scrubs++;shoulders.push(shape.scrub);continue;}
      if(shape.height===.027&&shape.vertices.length>=5){
        const xs=shape.vertices.map(p=>p.x),zs=shape.vertices.map(p=>p.z);
        const span=Math.max(Math.max(...xs)-Math.min(...xs),Math.max(...zs)-Math.min(...zs));
        if(span>2.65)large++;
      }
      expect(shape.vertices.every(p=>p.x>=box.x0-1e-6&&p.z>=box.z0-1e-6&&p.x<=box.x1+1e-6&&p.z<=box.z1+1e-6)).toBe(true);
      expect(shape.vertices.every(p=>shore(p.x,p.z)>1.9)).toBe(true);
      notches+=Number(shape.height>.021);
      cracks+=Number(shape.height<.021);
    }
    if(damage.length>40){
      expect(drawRoadDamage(seed,d,box,paved,shore)).toEqual(damage);
      const points=damage.flatMap(s=>s.vertices);
      const x=points.reduce((s,p)=>s+p.x,0)/points.length,z=points.reduce((s,p)=>s+p.z,0)/points.length;
      shots.push({x,z,areas:damage.length,wet:shore(x,z)<4});
    }
    for(let i=0;i<32;i+=2)for(let j=0;j<32;j+=2){
      const x=box.x0+i+.5,z=box.z0+j+.5;
      const amount=potholeSeverity(seed,d,x,z,shore);
      if(shore(x,z)<=3.2)expect(amount).toBe(0);
      if(amount>.30&&terrain(x,z).street<3.2){
        tank??={x,z,amount};
        damagePoints++;
      }
    }
  }
  expect(notches).toBeGreaterThan(200);
  expect(cracks).toBeGreaterThan(100);
  expect(damagePoints).toBeGreaterThan(12);
  expect(scrubs).toBeGreaterThan(5);
  expect(large).toBeGreaterThan(3);
  if(process.env.DAWN_ROAD_FIXTURES)writeFileSync(process.env.DAWN_ROAD_FIXTURES,JSON.stringify({shots,tank,shoulders}));
},16000);

test("worn stripes are irregular and clipping never expands painted markings",()=>{
  const marked:StreetPatch={kind:"line",x0:24.83,x1:32.89,z0:-1.6,z1:-1.42};
  const paint=chopRoadMark(marked,550);
  expect(paint.length).toBeGreaterThan(2);
  expect(paint.every(r=>r.x0>=marked.x0&&r.x1<=marked.x1&&r.z0===marked.z0&&r.z1===marked.z1)).toBe(true);
  expect(paint.reduce((sum,p)=>sum+p.x1-p.x0,0)).toBeLessThan(marked.x1-marked.x0-.55);
  expect(chopRoadMark({...marked,kind:"deck"},550)).toEqual([{...marked,kind:"deck"}]);
});
