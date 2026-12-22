import {expect,test} from "vitest";
import {generate,urbanDistricts,terrain,sites,shore,pruneRegion,expandAround,roadDistance} from "../src/engine/region";
import {route} from "../src/config/route";

test("authored places are inserted into the endless world without relocating houses or quests",()=>{
  for(const seed of ["dawn","winter","north"]){
    generate(seed);
    const districts=[...urbanDistricts.values()].filter(d=>d.authored);
    expect(districts.length).toBeGreaterThanOrEqual(2);
    expect(new Set(districts.map(d=>d.authored!.name)).size).toBe(districts.length);
    for(const d of districts){
      const a=d.authored!;
      expect(a.props.length).toBeGreaterThanOrEqual(3);
      expect(a.paths.some(line=>line.some((p,i)=>i>0&&p.x!==line[i-1].x&&p.z!==line[i-1].z))).toBe(true);
      for(const p of a.props){
        expect(shore(p.x,p.z)).toBeGreaterThan(1.4);
        expect(terrain(p.x,p.z).street).toBeGreaterThan(3.65);
      }
    }
    const signature=JSON.stringify(districts.map(d=>[d.id,d.authored]));
    const quests=route.map(p=>[p.x,p.z]);
    const address=sites.slice(0,20).map(p=>[p.x,p.z,p.radius]);
    generate(seed);
    expect(JSON.stringify([...urbanDistricts.values()].filter(d=>d.authored).map(d=>[d.id,d.authored]))).toBe(signature);
    expect(sites.slice(0,20).map(p=>[p.x,p.z,p.radius])).toEqual(address);
    expect(route.map(p=>[p.x,p.z])).toEqual(quests);
  }
},20000);
test("capital has an irregular service lane connected to the genuine traffic graph",()=>{
  generate("dawn");
  const d=urbanDistricts.get("0,0")!, a=d.authored!;
  expect(a.street).toBe(true);
  const irregular=d.streets.filter(s=>[s.a,s.b].every(p=>Math.max(Math.abs(p.x-a.x),Math.abs(p.z-a.z))<=25)
    &&[s.a,s.b].some(p=>Math.abs(p.x-a.x)<24&&Math.abs(p.z-a.z)<24));
  expect(irregular.length).toBeGreaterThanOrEqual(4);
  for(const s of irregular)expect(roadDistance((s.a.x+s.b.x)/2,(s.a.z+s.b.z)/2)).toBeLessThan(.01);
  const old=JSON.stringify(a);
  expandAround({x:38400,z:-21120});pruneRegion({x:38400,z:-21120});
  expect(urbanDistricts.get("0,0")).toBeUndefined();
  expect([...urbanDistricts.values()].some(d=>d.kind==="town"&&!d.authored)).toBe(true);
  expandAround({x:0,z:0});
  expect(JSON.stringify(urbanDistricts.get("0,0")!.authored)).toBe(old);
});

import {authoredRoom} from "../src/engine/authoredRooms";
test("six hand-designed story rooms leave the center and door unobstructed",()=>{
  for(const i of [1,2,3,5,8,11]){
    const props=authoredRoom({x:70,z:80,radius:8},i);
    expect(props).toHaveLength(2);
    for(const p of props)expect(Math.abs(p.x-70)-p.w*.5).toBeGreaterThanOrEqual(1.8);
  }
  expect(authoredRoom({x:70,z:80,radius:8},1).map(p=>p.type)).not.toEqual(authoredRoom({x:70,z:80,radius:8},2).map(p=>p.type));
});
test("small scripted rooms do not block alternating stair approaches",()=>{
  for(const r of [6,8,10,12])for(const i of [1,2,3,5,8,11]){
    for(const p of authoredRoom({x:0,z:0,radius:r},i)){
      expect([-2.8,-1.25].some(l=>Math.abs(p.x-l)<p.w*.5+1.02&&p.z+p.d*.5>-.9&&p.z-p.d*.5<5.4)).toBe(false);
    }
  }
});
