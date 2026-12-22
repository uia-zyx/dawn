import {expect,test} from "vitest";
import {cityLifeBudget,createActivityIndex,localCityActivities} from "../src/engine/cityActivityPlan";
import {generate,urbanDistricts} from "../src/engine/region";
import {seedKey} from "../src/engine/scenery";
import {peaceBeforeCityRuin} from "../src/config/cityPopulation";

test("the actual capital yields deterministic workplaces, market booths, parks, benches and transit anchors",()=>{
  generate("dawn");
  const district=urbanDistricts.get("0,0")!,i=createActivityIndex(seedKey("dawn"),district);
  expect([...i]).toEqual([...createActivityIndex(seedKey("dawn"),district)]);
  const all=[...i.values()].flat();
  expect(new Set(all.map(a=>a.kind))).toEqual(new Set(["bench","market","park","street","transit","work"]));
  expect(all.filter(a=>a.kind==="work"&&a.home).length).toBeGreaterThan(30);
  const local=localCityActivities(i,district.hub,45);
  expect(local.length).toBeGreaterThan(4);
  expect(local.every(p=>Math.hypot(p.x-district.hub.x,p.z-district.hub.z)<=45)).toBe(true);
  for(const counts of Object.values(cityLifeBudget)){
    expect(counts.walk+counts.activities).toBeLessThan(42);
    expect(counts.traffic).toBeLessThanOrEqual(15);
  }
});
test("normal opening and scripted evacuation cannot create hostile-phase city population",()=>{
  expect(peaceBeforeCityRuin({step:0})).toBe(true);
  expect(peaceBeforeCityRuin({step:1})).toBe(true);
  expect(peaceBeforeCityRuin({step:3})).toBe(true);
  expect(peaceBeforeCityRuin(null)).toBe(false);
});
