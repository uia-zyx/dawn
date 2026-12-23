import { expect,test } from "vitest";
import { interiorFloor,siteFloorFinish,infillFloorFinish } from "../src/engine/interiorFloor";
import { stairLane } from "../src/engine/stairPlan";
const inside=(q:{x:number;z:number;w:number;d:number},x:number,z:number)=>Math.abs(q.x-x)<q.w*.5&&Math.abs(q.z-z)<q.d*.5;
test('street-floor slab covers the whole prepared foundation and entrance, including every finish seam',()=>{
  for(const finish of ['timber','tile','concrete'] as const)for(const [w,d] of [[11,11],[17,17],[12,7],[30,30]]){
    const boxes=interiorFloor(w,d,1,finish), slabs=boxes.filter(b=>b.h===.18);
    expect(slabs).toHaveLength(1);
    expect(slabs[0].w).toBe(w);expect(slabs[0].d).toBe(d);
    expect(slabs[0].y+slabs[0].h*.5).toBeGreaterThan(.030);
    expect(boxes.every(b=>b.w>0&&b.d>0&&Math.abs(b.x)+b.w*.5<=w*.5+.0001&&Math.abs(b.z)+b.d*.5<=d*.5+.0001)).toBe(true);
    expect(boxes.filter(b=>b.h===.012).every(b=>b.y+b.h*.5<=.0651)).toBe(true);
    expect(boxes.length).toBeLessThan(600);
  }
});
test('upper floors retain the complete original stairwell and landing geometry',()=>{
  for(let floor=2;floor<=15;floor++){
    const boxes=interiorFloor(11,11,floor,'timber');const slabs=boxes.filter(b=>b.h===.18);
    for(const x of [-4.6,-.1,3.8])expect(slabs.some(b=>inside(b,x,2))).toBe(true);
    const lane=stairLane(floor-1);
    for(const z of [.1,2,3.9])expect(boxes.some(b=>inside(b,lane,z))).toBe(false);
    expect(slabs.some(b=>inside(b,lane,-.3))).toBe(true);
    expect(slabs.some(b=>inside(b,lane,4.2))).toBe(true);
    expect(Math.max(...boxes.map(b=>b.y+b.h*.5))).toBeCloseTo((floor-1)*2.8);
  }
});
test('residential, clinic and industrial finishes use their actual PBR material families',()=>{
  expect(siteFloorFinish(14)).toBe('timber');expect(siteFloorFinish(2)).toBe('tile');
  expect(siteFloorFinish(14,true)).toBe('tile');expect(siteFloorFinish(3)).toBe('concrete');
  expect(infillFloorFinish('garage')).toBe('concrete');expect(infillFloorFinish('rowhouse')).toBe('timber');
  expect(interiorFloor(10,8,1,'timber').every(b=>b.surface==='wood')).toBe(true);
  expect(interiorFloor(10,8,1,'tile').every(b=>b.surface==='concrete')).toBe(true);
});
