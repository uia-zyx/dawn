import { expect,test } from "vitest";
import { arable,equipmentParts,fieldAt,fieldInCell,seedKey,treeParts,vegetationLimits,type Equipment } from "../src/engine/scenery";
import { bogStep,footingStep,mudDepth,vehicleSpec } from "../src/config/offroad";
import { sequence } from "../src/config/film";
test("tree silhouettes vary by seed, climate and species, under fixed scene budgets",()=>{
  for(let i=0;i<30;i++) for(const pine of [true,false]) {
    const params=[seedKey("dawn"),i*13.85-50,i*-29.2,pine,i%2===0] as const;
    const full=treeParts(...params,false), low=treeParts(...params,true);
    expect(full).toEqual(treeParts(...params,false));
    expect(full.length).toBeLessThanOrEqual(vegetationLimits.tree);
    expect(low.length).toBeLessThanOrEqual(vegetationLimits.treeLow);
    expect(low.length).toBeLessThan(full.length);
    expect(treeParts(seedKey("wild"),...params.slice(1) as [number,number,boolean,boolean],false)).not.toEqual(full);
  }
});
test("fields persist across views and machinery stays within static batch budgets",()=>{
  const seed=seedKey("dawn");
  const fields=Array.from({length:32},(_,n)=>fieldInCell(seed,n-16,n%5)).filter(f=>!!f);
  expect(fields.length).toBeGreaterThan(10);
  expect(new Set(fields.map(f=>f.crop)).size).toBe(3);
  for(const field of fields) expect(fieldAt(seed,field.x,field.z)).toEqual(field);
  expect(arable({road:0,edge:13,h:1,wet:false})).toBe(false);
  for(const kind of ["tractor","combine","wreck","military-truck","tracked-wreck"] as Equipment[]){
    expect(equipmentParts(kind,0x965136,false).length).toBeLessThan(32);
    expect(equipmentParts(kind,0x965136,true).length).toBeLessThanOrEqual(equipmentParts(kind,0x965136,false).length);
  }
});
test("roads stay driveable; continuous throttle bogs a low-grip car, rocking frees it",()=>{
  const wet={road:23,edge:3,h:0,wet:true,patch:.43};
  const depth=mudDepth(wet,1);
  expect(depth).toBeGreaterThan(.8);
  expect(mudDepth({...wet,road:0},1)).toBe(0);
  let bog={sink:0,last:0,release:0};
  for(let i=0;i<140;i++) bog=bogStep(bog,depth,1,1,1,.04);
  expect(bog.sink).toBeGreaterThan(.79);
  for(let i=0;i<4;i++) bog=bogStep(bog,depth,i%2?1:-1,1,1,.12);
  expect(bog.sink).toBeLessThan(.5);
  let feet=0;
  for(let i=0;i<80;i++) feet=footingStep(feet,depth,true,true,.04);
  expect(feet).toBeGreaterThan(.78);
  for(let i=0;i<75;i++) feet=footingStep(feet,depth,true,false,.04);
  expect(feet).toBe(0);
  expect(vehicleSpec("pickup").liters).toBeGreaterThan(vehicleSpec("sedan").liters);
});
test("the protagonist learns about a year in a forest bunker before the first chapter",()=>{
  const film=sequence(0,[],"");
  expect(film[0][0]).toBe("ward");
  expect(film[0][1]).toContain("ЛЕСНОЙ БУНКЕР");
  expect(film[1][2]).toContain("Ты был в коме");
  expect(film[1][2]).toContain("год");
});
