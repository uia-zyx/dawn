import {expect,test} from "vitest";
import {curve,hubAt} from "../src/config/expedition";
import {generate,expandAround,pruneRegion,roads,roadDistance,sites,terrain,urbanDistricts,villages} from "../src/engine/region";
import {route} from "../src/config/route";

test("the walkable capital generates connected paved districts, parks, offices and apartments",()=>{
  for(const seed of ["dawn","winter","north","Аврора","6","bridge","holiday"]){
    generate(seed);
    const metro=[...urbanDistricts.values()].filter(d=>d.kind==="metro");
    const office=sites.filter(s=>s.landmark==="office");
    expect(metro).toHaveLength(5);
    expect(office.length).toBeGreaterThan(12);
    expect(new Set(office.map(s=>s.name.split(" · ").at(-1)?.replace(/ \d+$/,""))).size).toBeGreaterThan(3);
    expect(metro.reduce((n,d)=>n+d.parks.length,0)).toBeGreaterThan(8);
    expect(sites.filter(s=>s.urban==="metro"&&s.landmark==="apartments"&&s.floors>=5).length).toBeGreaterThan(90);
    for(const d of metro){
      expect(d.streets.length).toBeGreaterThan(12);
      const points=new Set(d.streets.flatMap(s=>[s.a,s.b]));
      expect([...points].some(p=>p.x===d.hub.x&&p.z===d.hub.z)).toBe(true);
      for(const row of d.lots){
        expect(row.access[0]).toEqual({x:row.x,z:row.z+row.radius+1});
        expect(row.access.at(-1)).toEqual(d.hub);
      }
    }
    const central=metro.find(d=>d.id==="0,0")!;
    expect(terrain(central.hub.x,central.hub.z).surface).toBe("asphalt");
    const side=central.streets.find(s=>s.a.x===s.b.x||s.a.z===s.b.z)!;
    expect(roadDistance((side.a.x+side.b.x)/2,(side.a.z+side.b.z)/2)).toBe(0);
    // The true expedition roads remain connected to each district hub.
    const a=hubAt(seed,0,0),b=hubAt(seed,1,0);
    for(const t of [.05,.18,.46,.88,.99]){
      const p=curve(a,b,t,10);
      expect(roadDistance(p.x,p.z)).toBeLessThan(1.05);
    }
  }
},16000);

test("far generation contains towns, villages, towers, airfields and fictional bases; district reload is deterministic",()=>{
  generate("dawn");
  const center=JSON.stringify(urbanDistricts.get("0,0"));
  const old=route.map(p=>[p.x,p.z]);
  expandAround({x:38400,z:-21120});
  pruneRegion({x:38400,z:-21120});
  expect(urbanDistricts.has("0,0")).toBe(false);
  expect([...urbanDistricts.values()].some(d=>d.kind==="town")).toBe(true);
  expect(villages.size).toBeGreaterThan(0);
  expect(["relay","airfield","base"].every(t=>sites.some(s=>s.landmark===t))).toBe(true);
  expect(roads.length).toBeLessThan(350000);
  expandAround({x:0,z:0});
  expect(JSON.stringify(urbanDistricts.get("0,0"))).toBe(center);
  expect(route.map(p=>[p.x,p.z])).toEqual(old);
});

test("developed blocks form a paved street network without paving the water or countryside",()=>{
  for(const seed of ["dawn","north","Аврора"]){
    generate(seed);
    const metro=[...urbanDistricts.values()].filter(d=>d.kind==="metro");
    let paved=0,parks=0,water=0,plazas=0;
    for(const district of metro){
      for(const block of Object.values(district.blocks)){
        for(const [dx,dz] of [[0,0],[4,4],[12,3],[-13,17],[-17,-8]]){
          const t=terrain(block.x+dx,block.z+dz);
          if(t.edge<0&&t.road>3.65){
            expect(t.surface).toBeUndefined();
            water++;
          }else if(t.edge>=.88&&t.road>5.9){
            expect(t.surface).toBeDefined();
          }
          if(t.surface==="courtyard"||t.surface==="promenade"||t.surface==="plaza"){
            expect(t.h).toBe(0);
            expect(t.wet).toBe(false);
            expect(t.edge).toBeGreaterThanOrEqual(.88);
            paved++;
          }
          if(t.surface==="park")parks++;
          if(t.surface==="plaza")plazas++;
        }
      }
    }
    expect(paved).toBeGreaterThan(300);
    expect(plazas).toBeGreaterThan(0);
    expect(parks).toBeGreaterThan(40);
    expect(water).toBeGreaterThan(0);
    expect(terrain(453,462).surface).toBeUndefined();
  }
},16000);
