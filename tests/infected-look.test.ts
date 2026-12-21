import { expect,test } from "vitest";
import { infectedLook,infectedSeed } from "../src/config/infectedLook";
import { schema } from "../src/config/save";

test("the infected have human skin tones, roles, sizes and stable distinguishable clothing",()=>{
  const roster=Array.from({length:64},(_,i)=>infectedLook(infectedSeed({x:i*3.1,z:i+12})));
  expect(new Set(roster.map(v=>v.outfit)).size).toBe(8);
  expect(new Set(roster.map(v=>v.cut)).size).toBe(6);
  expect(new Set(roster.map(v=>v.skin)).size).toBeGreaterThan(5);
  for(const a of roster){
    expect(a.height).toBeGreaterThan(.9);
    expect(a.height).toBeLessThan(1.09);
    expect((a.skin>>16)&255).toBeGreaterThan((a.skin>>8)&255);
  }
  expect(infectedLook(2384,"tank").height).toBeLessThan(1.18);
  expect(infectedLook(2384,"tank").build).toBeGreaterThan(infectedLook(2384).build);
});

test("persistent identity wins over moving coordinates and works with old compact saves",()=>{
  const appearanceSeed=infectedSeed({x:14,z:69,type:"runner"});
  expect(infectedLook(infectedSeed({x:800,z:-18,type:"runner",appearanceSeed}),"runner"))
    .toEqual(infectedLook(appearanceSeed,"runner"));
  const old=[10,20,0,65,0,"runner",4,.36,0,false,null,true];
  expect(schema.shape.restingPacked.parse([old])[0]).toHaveLength(12);
  expect(schema.shape.restingPacked.parse([[...old,appearanceSeed]])[0][12]).toBe(appearanceSeed);
 });
