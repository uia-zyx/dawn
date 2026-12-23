import {expect,test} from "vitest";
import {generate,urbanDistricts,shore,terrain} from "../src/engine/region";
import {streetPockets,pocketOverlaps} from "../src/engine/urbanStreetLife";
import {isInfillBuilding} from "../src/engine/urbanInfill";
import {seedKey} from "../src/engine/scenery";
test("city pockets stay inside their chunk, keep roads and fit distinct budgets",()=>{
 const seed="dawn";generate(seed);const city=urbanDistricts.get("0,0")!;
 let count=0;const kinds=new Set<string>();
 for(let i=-9;i<=9;i++)for(let j=-9;j<=9;j++){
   const x0=i*32,z0=j*32;
   const safe=(p:Parameters<typeof streetPockets>[3] extends (x:infer P)=>boolean?P:never)=>
     [-p.w/2,0,p.w/2].every(dx=>[-p.d/2,0,p.d/2].every(dz=>shore(p.x+dx,p.z+dz)>2.1&&terrain(p.x+dx,p.z+dz).street>6.12));
   const pockets=streetPockets(seedKey(seed),city,{x0,z0},safe,false);
   expect(pockets).toEqual(streetPockets(seedKey(seed),city,{x0,z0},safe,false));
   expect(pockets.length).toBeLessThanOrEqual(5);
   expect(streetPockets(seedKey(seed),city,{x0,z0},safe,true).length).toBeLessThanOrEqual(2);
   for(const [k,p] of pockets.entries()){
      expect(p.x-p.w/2).toBeGreaterThan(x0);expect(p.x+p.w/2).toBeLessThan(x0+32);
      expect(p.z-p.d/2).toBeGreaterThan(z0);expect(p.z+p.d/2).toBeLessThan(z0+32);
      expect(pockets.slice(k+1).some(q=>pocketOverlaps(p,q,1.79))).toBe(false);
      expect(safe(p)).toBe(true);kinds.add(p.kind);count++;
   }
 }
 expect(count).toBeGreaterThan(45);expect(kinds.size).toBeGreaterThanOrEqual(3);
});
test("additive infill gives existing city blocks extra buildings and gardens",()=>{
 generate("dawn");
 const cities=[...urbanDistricts.values()].filter(d=>d.kind==="metro");
 const additions=cities.flatMap(d=>d.infill??[]).filter(p=>p.id.endsWith("#annex"));
 expect(additions.length).toBeGreaterThan(65);
 expect(additions.every(p=>isInfillBuilding(p.kind))).toBe(true);
 expect(cities.flatMap(d=>d.infill??[]).filter(p=>p.id.endsWith("#garden")).length).toBeGreaterThan(65);
});
