import {expect,test} from "vitest";
import {equipmentParts,medicalBed,medicalFixtures} from "../src/config/campWardArt";
import {generate} from "../src/engine/region";
import {planEpisode} from "../src/engine/episodeLayout";

test("medical beds have a frame, bedding, rails and explicit materials within their footprints",()=>{
  const w=1.6,d=2.1,parts=medicalBed(w,d,0xb7bd9c);
  expect(parts.length).toBeGreaterThan(12);
  for(const p of parts){
    expect(Math.abs(p.x)+p.w/2).toBeLessThanOrEqual(w/2+.001);
    expect(Math.abs(p.z)+p.d/2).toBeLessThanOrEqual(d/2+.001);
    expect(p.y-p.h/2).toBeGreaterThanOrEqual(0);
  }
  expect(new Set(parts.map(p=>p.surface))).toEqual(new Set(["paintedMetal","metal","rubber","fabric"]));
});
test("clinic equipment stays at the walls and leaves the plot's spawn, bedside conversation and entry free",()=>{
  generate("dawn");const plan=planEpisode("dawn",true);
  const props=plan.props.filter(p=>medicalFixtures.some(f=>f.type===p.type));
  expect(props.length).toBe(medicalFixtures.length);
  for(const p of props){
    expect(equipmentParts(p.type as typeof medicalFixtures[number]["type"],p.w,p.d,p.color).length).toBeGreaterThan(2);
    const clear=(q:{x:number,z:number})=>Math.hypot(Math.max(0,Math.abs(q.x-p.x)-p.w/2),Math.max(0,Math.abs(q.z-p.z)-p.d/2));
    expect(clear(plan.refuge)).toBeGreaterThan(1.3);
    expect(clear(plan.goals[2])).toBeGreaterThan(1.3);
    for(let i=0;i<8;i++)expect(clear({x:plan.center.x-14,z:plan.center.z-9+i})).toBeGreaterThan(.6);
  }
});
import {campGroundDetail} from "../src/config/campWardArt";
test("prepared camp paths and tents stay clear while grass remains at the edges",()=>{
  expect(campGroundDetail(-14,-9).grass).toBe(0);
  expect(campGroundDetail(0,20)).toEqual({grass:0,gravel:true});
  expect(campGroundDetail(24,22).grass).toBeGreaterThan(.27);
});
