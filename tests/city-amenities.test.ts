import {expect,test} from "vitest";
import {amenityGround,neighborhoodKey} from "../src/engine/cityAmenities";
import {generate,shore,terrain,urbanDistricts,sites,expandAround,pruneRegion} from "../src/engine/region";
import {writeFileSync} from "node:fs";

test("street stops have a real carriageway and an unobstructed pedestrian waiting place",()=>{
  for(const seed of ["dawn","winter","Аврора"]){
    generate(seed);
    const metro=[...urbanDistricts.values()].filter(d=>d.kind==="metro");
    let served=0;
    for(const district of metro){
      for(const stop of district.stops??[]){
        const rel=stop.vertical?stop.x-stop.wait.x:stop.z-stop.wait.z;
        expect(Math.sign(rel)).toBe(stop.side);
        expect(Math.abs(rel)).toBeCloseTo(2.37);
        expect(terrain(stop.wait.x,stop.wait.z).surface).toBe("sidewalk");
        expect(terrain(stop.vertical?stop.x-stop.side*7.52:stop.x,
          stop.vertical?stop.z:stop.z-stop.side*7.52).surface).toBe("asphalt");
        expect(Math.min(shore(stop.x,stop.z),shore(stop.wait.x,stop.wait.z))).toBeGreaterThan(2);
        expect(sites.filter(p=>Math.max(Math.abs(p.x-stop.x),Math.abs(p.z-stop.z))<p.radius+1)).toHaveLength(0);
        served++;
      }
    }
    expect(served).toBeGreaterThanOrEqual(10);
  }
},16000);

test("residential courts provide garden ground and connected routes without moving lots",()=>{
  generate("dawn");
  const districts=[...urbanDistricts.values()].filter(d=>d.kind==="metro");
  const given=new Set(),parks=[];
  const samples=[];
  for(const d of districts)for(const y of Object.values(d.yards??{})){
    given.add(y.use);
    expect(d.lots.some(l=>l.landmark==="apartments"&&neighborhoodKey(d,l.x,l.z)===neighborhoodKey(d,y.x,y.z))).toBe(true);
    expect(amenityGround(y,y.x,y.pathTo+.1)).toBe("parkPath");
    expect(terrain(y.x,y.pathTo-.35).surface).toBe("sidewalk");
    expect(Math.abs(y.pathTo-y.z)).toBeGreaterThanOrEqual(5);
    expect(terrain(y.x-2,y.z+2).surface).toBe(y.use==="garden"?"park":"parkPath");
    expect(sites.filter(s=>Math.abs(s.x-y.x)<s.radius+y.wid&&Math.abs(s.z-y.z)<s.radius+y.dep)).toHaveLength(0);
    parks.push(y);
    samples.push({district:d.id,...y});
  }
  expect(given).toEqual(new Set(["garden","sport","play"]));
  expect(parks.length).toBeGreaterThanOrEqual(9);
  const old=districts.map(d=>JSON.stringify([d.id,d.yards,d.stops,d.lots]));
  if(process.env.DAWN_AMENITY_FIXTURE)writeFileSync(process.env.DAWN_AMENITY_FIXTURE,
    JSON.stringify({yards:samples,stops:districts.flatMap(d=>d.stops??[])}));
  pruneRegion({x:24000,z:12000});
  expandAround({x:0,z:0});
  expect([...urbanDistricts.values()].filter(d=>d.kind==="metro").map(d=>JSON.stringify([d.id,d.yards,d.stops,d.lots]))).toEqual(old);
},16000);
