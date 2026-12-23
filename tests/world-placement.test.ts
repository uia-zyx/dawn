import {describe,expect,it} from "vitest";
import {runPlacementScan} from "./world-placement-scan";
import {villageHouseClearance} from "../src/engine/villagePlan";
import {infrastructureClearance} from "../src/engine/infrastructurePlan";

import {expandAround,generate,powerDistricts,pruneRegion,sites,villages} from "../src/engine/region";

/** Opt-in exhaustive deterministic generation profile:
 * DAWN_LAYOUT_VARIANTS=131072 DAWN_LAYOUT_JSON=/tmp/layout.json npm test -- tests/world-placement.test.ts
 * Each iteration actually generates one village and one utilities plan;
 * separate pure functions count as two executions, not a fictional playthrough.
 */
describe("deterministic placement regression",()=>{
  it("uses square house footprints with a 2m lane, not centre-distance alone",()=>{
    expect(villageHouseClearance({x:0,z:0},{x:9,z:9})).toBe(false);
    expect(villageHouseClearance({x:0,z:0},{x:13,z:0})).toBe(true);
  });
  it("uses real expanded footprints for runway, tower and depot",()=>{
    const p={x:0,z:0,radius:10,infrastructure:"airfield" as const};
    expect(infrastructureClearance(p,{x:14,z:31},1.4)).toBe(false);
    expect(infrastructureClearance({...p,infrastructure:"radio",radius:6},{x:8.25,z:-2.5},1.4)).toBe(false);
    expect(infrastructureClearance({...p,infrastructure:"depot",radius:8},{x:-11.1,z:-1},1.4)).toBe(false);
    expect(infrastructureClearance(p,{x:-20,z:0},1.4)).toBe(true);
  });
  it("runs independently seeded layouts on dry, wet, narrow and obstructed terrain",()=>{
    runPlacementScan();
  },300000);
  it("revisits real streamed sites and villages without changing their serialized positions",()=>{
    generate("dawn");
    const homes=JSON.stringify(villages.get("0,0"));
    const points=()=>sites.filter(s=>s.infrastructure&&Math.abs(s.x)<512&&Math.abs(s.z)<512).map(({x,z,infrastructure})=>({x,z,infrastructure}));
    const before=JSON.stringify(points()),poles=JSON.stringify(powerDistricts.get("0,0")?.poles);
    pruneRegion({x:12000,z:12000});expandAround({x:0,z:0});
    expect(JSON.stringify(points())).toBe(before);
    expect(JSON.stringify(villages.get("0,0"))).toBe(homes);
    expect(JSON.stringify(powerDistricts.get("0,0")?.poles)).toBe(poles);
  },25000);
});
