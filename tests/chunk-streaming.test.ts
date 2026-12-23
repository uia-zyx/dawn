import {expect,test} from "vitest";
import {approachingChunks,nextBoundarySeconds,streamWorkDue} from "../src/config/chunkPrefetch";

test("walker predicts a collision edge more than three seconds before crossing",()=>{
  expect(approachingChunks(5,16,5,0)).toEqual([]);
  expect(approachingChunks(13,16,5,0)).toEqual([{x:2,z:0},{x:2,z:-1},{x:2,z:1}]);
  expect(nextBoundarySeconds(13,16,5,0)).toBeCloseTo(3.8);
});
test("diagonal preview includes intermediate ring and final corner",()=>{
  const edge=approachingChunks(30,26,10,10);
  expect(edge).toHaveLength(6);
  expect(edge.some(p=>p.x===2&&p.z===-1)).toBe(true);
  expect(edge.some(p=>p.x===2&&p.z===2)).toBe(true);
  expect(new Set(edge.map(p=>p.x+","+p.z)).size).toBe(edge.length);
});
test("negative reverse travel and stopped motion have sensible deadlines",()=>{
  expect(nextBoundarySeconds(-32,0,-6,0)).toBe(0);
  expect(nextBoundarySeconds(-32,0,6,0)).toBeCloseTo(32/6);
  expect(nextBoundarySeconds(0,0,0,0)).toBe(Infinity);
  expect(approachingChunks(0,0,.1,.1)).toEqual([]);
});
test("slow frames cannot starve the optional stages",()=>{
  expect(streamWorkDue(false,.01,2)).toBe(false);
  expect(streamWorkDue(false,.21,2)).toBe(true);
  expect(streamWorkDue(false,.01,.5)).toBe(true);
  expect(streamWorkDue(true,.08,2)).toBe(true);
});
