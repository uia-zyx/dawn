import {expect,test} from "vitest";
import {streetPatches,intersect} from "../src/engine/streetSurfaces";
import {sunlightDirection} from "../src/config/valleyLight";

const a={x:32,z:0};
const avenue=[
  {a,b:{x:-18,z:0},main:true},
  {a,b:{x:82,z:0},main:true},
  {a,b:{x:32,z:-50},main:false},
  {a,b:{x:32,z:50},main:false},
];
const area=(p:{x0:number;x1:number;z0:number;z1:number})=>(p.x1-p.x0)*(p.z1-p.z0);
test("pavement is joined across the intersection and chunk border without overlapping faces",()=>{
  const dry=()=>10;
  const left=streetPatches(avenue,{x0:0,z0:-16,x1:32,z1:16},dry);
  const right=streetPatches(avenue,{x0:32,z0:-16,x1:64,z1:16},dry);
  const whole=streetPatches(avenue,{x0:0,z0:-16,x1:64,z1:16},dry);
  for(const kind of ["asphalt","pavement","line","zebra","curb"] as const){
    const both=[...left,...right].filter(p=>p.kind===kind);
    const all=whole.filter(p=>p.kind===kind);
    expect(both.length).toBeGreaterThan(0);
    expect(both.reduce((n,p)=>n+area(p),0)).toBeCloseTo(all.reduce((n,p)=>n+area(p),0));
  }
  const floors=whole.filter(p=>p.kind==="pavement"||p.kind==="asphalt");
  expect(floors.every((p,i)=>floors.slice(i+1).every(q=>!intersect(p,q)))).toBe(true);
});

test("wet crossing keeps an uninterrupted carriageway but has no floating pavers or zebra",()=>{
  const bounds={x0:17,z0:-15,x1:47,z1:15};
  const patches=streetPatches(avenue,bounds,()=>-5);
  expect(patches.some(p=>p.kind==="asphalt"&&p.x1-p.x0>=15)).toBe(true);
  expect(patches.every(p=>p.kind==="asphalt"||p.kind==="line")).toBe(true);
});
test("sun changes azimuth between morning and dusk and shadows shorten near noon",()=>{
  const a=sunlightDirection(8.9),b=sunlightDirection(12),c=sunlightDirection(18.3);
  expect(a.x).toBeLessThan(0);
  expect(c.x).toBeGreaterThan(0);
  expect(b.y).toBeLessThan(a.y);
  expect(b.y).toBeLessThan(c.y);
  expect([a,b,c].every(p=>Math.abs(Math.hypot(p.x,p.y,p.z)-1)<1e-8)).toBe(true);
});
