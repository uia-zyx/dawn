import {expect,test} from "vitest";
import {bearing,dialFrequency,planDiscovery,titleOf} from "../src/config/exploration";
import {schema} from "../src/config/save";
test("seeds yield deterministic, distinct books and usable two-part leads",()=>{
 const sample=[];
 for(let a=-12;a<12;a++)for(let b=-3;b<3;b++){
  const p=planDiscovery("dawn",a,b,()=>true);
  expect(p).toEqual(planDiscovery("dawn",a,b,()=>true));
  if(p){
    sample.push(p);expect(titleOf(p)).not.toBe("");
    if(p.kind!=="book")expect(Math.hypot(p.x-p.destination.x,p.z-p.destination.z)).toBeGreaterThan(14);
  }
 }
 expect(new Set(sample.map(p=>p.kind))).toEqual(new Set(["book","supply","signal","trail"]));
 expect(planDiscovery("dawn",4,6,()=>false)).toBeUndefined();
 expect(new Set([0,1,2,3].map(dialFrequency)).size).toBe(4);
 expect(bearing({x:0,z:0},{x:0,z:-8})).toBe("север");
});
test("old and current journal states survive schema migration",()=>{
 expect(schema.shape.discoveries.parse(undefined)).toEqual([]);
 const p={id:"-1:0",x:1,z:2,destination:{x:28,z:2},kind:"signal",variant:3,state:2};
 expect(schema.shape.discoveries.parse([p])).toEqual([p]);
 expect(schema.shape.discoveries.safeParse([{...p,x:1e11}]).success).toBe(false);
});
