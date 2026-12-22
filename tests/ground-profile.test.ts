import { expect,test } from "vitest";
import { elevation, excavated, expandAround, generate, heights, roadDistance, roads, sites, terrain } from "../src/engine/region";
import { featherGrade, groundNormal, groundTriangle } from "../src/engine/groundProfile";
import { authoredGroundHeight } from "../src/engine/groundSurface";
import { ruts } from "../src/engine/ruts";
import { habitat } from "../src/engine/biomes";

test("physics solves the same world-grid triangle, including rut/dig corners",()=>{
  heights.clear(); excavated.clear(); ruts.clear();
  heights.set("31,0",10); heights.set("32,0",12); heights.set("31,1",11); heights.set("32,1",20);
  excavated.set("32,1",.5); ruts.set("31,0",.2);
  expect(elevation(31.2,.3)).toBeCloseTo(groundTriangle(9.8,12,11,19.5,.2,.3));
  expect(elevation(31.83,.77)).toBeCloseTo(groundTriangle(9.8,12,11,19.5,.83,.77));
  expect(elevation(32,.5)).toBeCloseTo(15.75);
  const a=groundNormal(9.8,14,12,19.5);
  expect(Math.hypot(...a)).toBeCloseTo(1);
  expect(a).toEqual(groundNormal(9.8,14,12,19.5));
  heights.clear(); excavated.clear(); ruts.clear();
});

test("dawn's actual North Pass road stays connected next to the named snowy ridge",()=>{
  generate("dawn");
  const x = 368172.39517338277, z = -41943.01734094489;
  expandAround({x,z});
  const shoreOfCut = Array.from({length:91},(_,i)=>authoredGroundHeight(x,z-i));
  expect(roadDistance(x,z)).toBeLessThan(1);
  expect(shoreOfCut[0]).toBeCloseTo(0);
  expect(Math.max(...shoreOfCut.slice(1).map((h,i)=>Math.abs(h-shoreOfCut[i])))).toBeLessThan(1.3);
  const onRoad=roads.filter(p=>Math.abs(p.x-x)<45&&Math.abs(p.z-z)<3.5);
  expect(onRoad.length).toBeGreaterThan(30);
  expect(onRoad.every(p=>authoredGroundHeight(p.x,p.z)<.5)).toBe(true);
  const peak=terrain(368184.5,-42153.5);
  expect(peak.h).toBeGreaterThan(110);
  expect(habitat(peak)).toBe("snow");
  expect(habitat(terrain(0,0))).not.toBe("snow");
},10_000);

test("prepared foothill building pads ease into taller ground without a steep edge",()=>{
  generate("dawn"); expandAround({x:367508.5,z:-41765.5});
  const garage=sites.find(p=>p.x===367439.5&&p.z===-41850.5)!;
  expect(garage).toBeTruthy();
  const g=Array.from({length:31},(_,i)=>authoredGroundHeight(garage.x,garage.z+garage.radius+i));
  expect(g[0]).toBe(0);
  expect(Math.max(...g.slice(1).map((h,i)=>Math.abs(h-g[i])))).toBeLessThan(.95);
  for(const height of [3,20,60,130]) for(let r=1;r<100;r++)
    expect(featherGrade(height,r)-featherGrade(height,r-1)).toBeLessThanOrEqual(.61);
},10_000);
