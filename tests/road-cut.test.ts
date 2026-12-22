import { expect,test } from "vitest";
import { elevation, generate, heights, shore, townDistrictAt } from "../src/engine/region";
import { buildRoadCuts, clearRoadCuts, drapeRoad, roadCutAt, splitCutCell } from "../src/engine/roadCutGrid";
import { suspensionAt } from "../src/engine/vehicleSupport";
import { seedKey } from "../src/engine/scenery";
import { streetPatches } from "../src/engine/streetSurfaces";
import type { Car,Point } from "../src/engine/types";
const area=(p:Point[])=>Math.abs(p.reduce((a,v,i)=>a+v.x*p[(i+1)%p.length].z-v.z*p[(i+1)%p.length].x,0))*.5;

test("Dawn's ruined avenue uses bounded recessed triangles for collision, rendering and suspension",()=>{
  generate("dawn");
  const rect={x0:-160,z0:-96,x1:-128,z1:-64};
  const district=townDistrictAt(-140,-75)!;
  const cells=buildRoadCuts("-5,-3",seedKey("dawn"),district,rect,shore,()=>false);
  expect(cells.size).toBeGreaterThan(0);
  expect(cells.size).toBeLessThan(260);
  let well={x:0,z:0,depth:0};
  for(let x=rect.x0;x<rect.x1;x+=.25)for(let z=rect.z0;z<rect.z1;z+=.25){
    const depth=roadCutAt(x,z);
    if(depth>well.depth) well={x,z,depth};
  }
  expect(well.depth).toBeGreaterThan(.15);
  expect(well.depth).toBeLessThanOrEqual(.24);
  expect(elevation(well.x,well.z)).toBeCloseTo(-well.depth,7);
  const c={x:well.x+1,z:well.z-1.3,angle:0} as Car;
  expect(suspensionAt(c).supports[1]).toBeCloseTo(elevation(well.x,well.z)-elevation(c.x,c.z),7);
  splitCutCell(Math.floor(well.x),Math.floor(well.z),tri=>{
    const q={x:tri.reduce((a,b)=>a+b.x,0)/3,z:tri.reduce((a,b)=>a+b.z,0)/3};
    expect(elevation(q.x,q.z)).toBeCloseTo(tri.reduce((n,p)=>n+elevation(p.x,p.z),0)/3,7);
  });
  const poly=[{x:well.x-3,z:well.z-3},{x:well.x+3,z:well.z-3},{x:well.x+3,z:well.z+3},{x:well.x-3,z:well.z+3}];
  let total=0,recess=0;
  drapeRoad(poly,cells,(p,cut)=>{total+=area(p);if(cut)recess+=area(p);});
  expect(total).toBeCloseTo(36,6);
  expect(recess).toBeGreaterThan(0);
  expect(recess).toBeLessThan(total);
  clearRoadCuts();heights.clear();
});

test("bridges, the peaceful city and camp exclusions never gain road holes",()=>{
  generate("dawn");
  const rect={x0:-128,z0:-96,x1:-96,z1:-64};
  const district=townDistrictAt(-101,-77)!;
  const deck=streetPatches(district.streets,rect,shore).filter(r=>r.kind==="deck");
  expect(deck.length).toBeGreaterThan(0);
  buildRoadCuts("-4,-3",seedKey("dawn"),district,rect,shore,()=>false);
  for(const a of deck)for(let x=a.x0+.25;x<a.x1-.25;x+=.25)for(let z=a.z0+.25;z<a.z1-.25;z+=.25)
    expect(roadCutAt(x,z)).toBe(0);
  expect(buildRoadCuts("-4,-3",seedKey("dawn"),district,rect,shore,()=>true).size).toBe(0);
  expect(buildRoadCuts("-4,-3",seedKey("dawn"),undefined,rect,shore,()=>false).size).toBe(0);
  clearRoadCuts();
});
