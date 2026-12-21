import { describe, expect, it } from "vitest";
import { crossarmHeight, infrastructureTypes, lineInsulators,
  planInfrastructure, spanCables } from "../src/engine/infrastructurePlan";
import { expandAround, generate, powerAt, powerDistricts, pruneRegion, shore, sites,
  terrain } from "../src/engine/region";
import { route } from "../src/config/route";

const hub={x:0,z:0};
const ends=[{x:1024,z:0},{x:0,z:1024},{x:-1024,z:0},{x:0,z:-1024}];
const nearRoad=(x:number,z:number,r:number)=>Math.min(Math.abs(x),Math.abs(z))<r;

describe("regional points of interest and power lines",()=>{
  it("varies the location types without changing a sector when entered again",()=>{
    const plan=(a:number,b:number)=>planInfrastructure(211,a,b,hub,ends,[],()=>8,nearRoad);
    expect(plan(0,0)).toEqual(plan(0,0));
    const present=new Set<string>();
    for(let n=0;n<40;n++){
      const p=planInfrastructure(n,0,0,hub,ends,[],()=>8,nearRoad);
      expect(p.places.length).toBeLessThanOrEqual(7);
      expect(p.poles.length).toBeLessThan(58);
      expect(p.spans.length).toBeLessThan(56);
      for(const q of p.places){
        expect(Math.max(Math.abs(q.x),Math.abs(q.z))).toBeLessThan(512-q.radius);
        expect(nearRoad(q.x,q.z,infrastructureTypes[q.infrastructure].gap+8)).toBe(false);
        present.add(q.infrastructure);
      }
    }
    expect(present).toEqual(new Set(Object.keys(infrastructureTypes)));
  });

  it("does not plant flooded free-standing poles and bridges a narrow gap",()=>{
    const water=(x:number,z:number)=>Math.abs(x-542)<8&&Math.abs(z)<32?-4:7;
    const power=planInfrastructure(211,0,0,hub,ends,[],water,nearRoad);
    expect(power.poles.every(p=>water(p.x,p.z)>1.3)).toBe(true);
    expect(power.spans.some(span=>span.a.x<534&&span.b.x>550)).toBe(true);
    const cables=spanCables(power.spans[0]);
    const line=cables.length/lineInsulators.length;
    expect(cables.length).toBeGreaterThan(9);
    for(let n=0;n<lineInsulators.length;n++){
      const pair=cables.slice(n*line,(n+1)*line);
      expect(pair[0].a.y).toBeCloseTo(crossarmHeight+.13);
      expect(pair.at(-1)?.b.y).toBeCloseTo(crossarmHeight+.13);
      expect(Math.min(...pair.map(p=>p.b.y))).toBeLessThan(crossarmHeight-.6);
      expect(pair.slice(1).every((p,i)=>JSON.stringify(p.a)===JSON.stringify(pair[i].b))).toBe(true);
    }
  });

  it("streams real infrastructure and ground clearance in generated sectors",()=>{
    generate("dawn");
    const start=route.map(p=>[p.x,p.z]);
    const district=powerDistricts.get("0,0")!;
    expect(district.spans.length).toBeGreaterThan(20);
    const places=sites.filter(s=>s.infrastructure);
    expect(places.length).toBeGreaterThanOrEqual(25);
    for(const p of district.poles){
      expect(shore(p.x,p.z)).toBeGreaterThanOrEqual(1.3);
      expect(powerAt(Math.floor(p.x/32),Math.floor(p.z/32)).poles).toContainEqual(p);
    }
    for(const s of district.spans)expect(terrain((s.a.x+s.b.x)/2,(s.a.z+s.b.z)/2).h).toBeLessThan(5);
    const before=places.filter(p=>Math.max(Math.abs(p.x),Math.abs(p.z))<512);
    pruneRegion({x:9000,z:9000});
    expect(powerDistricts.has("0,0")).toBe(false);
    expandAround({x:0,z:0});
    expect(sites.filter(p=>p.infrastructure&&Math.max(Math.abs(p.x),Math.abs(p.z))<512)).toEqual(before);
    expect(powerDistricts.get("0,0")?.spans).toEqual(district.spans);
    expect(route.map(p=>[p.x,p.z])).toEqual(start);
  });
});
