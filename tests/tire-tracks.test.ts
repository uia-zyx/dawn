import {expect,test} from "vitest";
import {clearTireTracks,pressTireTrace,restoreTireTracks,tireTrackAt,tireTrackCell,tireTrackRecords,trackPressure} from "../src/engine/tireTracks";
import {elevation,heights} from "../src/engine/region";
import {schema} from "../src/config/save";
const load={road:false,moisture:.85,load:1.2,slip:.25,distance:.2,dt:.02,broken:0};
test("four-wheel contact deforms wet soil far more than intact asphalt",()=>{
  clearTireTracks();const wet=trackPressure(load),road=trackPressure({...load,road:true,moisture:.1});
  expect(wet.depth).toBeGreaterThan(road.depth*12);
  for(let i=0;i<8;i++){
    pressTireTrace(10.25,4.25,load);pressTireTrace(12.25,4.25,load);
    pressTireTrace(16.25,4.25,{...load,road:true,moisture:.1});
  }
  expect(tireTrackAt(10.25,4.25)[0]).toBeGreaterThan(.1);
  expect(tireTrackAt(11.25,4.25)).toEqual([0,0,0]);
  expect(tireTrackAt(16.25,4.25)[0]).toBeLessThan(.015);
  expect(tireTrackAt(16.25,4.25)[1]).toBeGreaterThan(.25);
  clearTireTracks();
});
test("quarter-metre tracks use shared collision height and survive save restore across chunk boundaries",()=>{
  clearTireTracks();heights.clear();
  for(let x=30;x<=33;x++)for(let z=-2;z<=2;z++)heights.set(x+","+z,1);
  for(let i=0;i<4;i++)pressTireTrace(32,0,load);
  expect(tireTrackCell(31,0)).toBe(true);
  expect(tireTrackCell(32,0)).toBe(true);
  const a=elevation(32,0),b=elevation(32-.001,0),c=elevation(32+.001,0);
  expect(a).toBeLessThan(.95);expect(Math.abs(b-c)).toBeLessThan(.002);
  const records=tireTrackRecords();
  expect(schema.shape.tireTracks.safeParse(records).success).toBe(true);
  clearTireTracks();expect(elevation(32,0)).toBe(1);
  restoreTireTracks(records);expect(elevation(32,0)).toBeCloseTo(a,4);
  expect(schema.shape.tireTracks.parse(undefined)).toEqual([]);
  clearTireTracks();heights.clear();
});
import {approachingChunks} from "../src/config/chunkPrefetch";
test("approaching vehicle prefetches only the next edge and doesn't reload current chunks",()=>{
  expect(approachingChunks(5,10,0,0)).toEqual([]);
  const edge=approachingChunks(23,16,16,0);
  expect(edge).toHaveLength(3);
  expect(edge.every(p=>p.x===2)).toBe(true);
  expect(edge[0]).toEqual({x:2,z:0});
  expect(approachingChunks(-23,-16,-16,0).every(p=>p.x===-3)).toBe(true);
});
