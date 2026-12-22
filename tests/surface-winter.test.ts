import { expect,test } from "vitest";
import { winterSurface } from "../src/config/surfaceWinter";
import { expandAround, generate, terrain } from "../src/engine/region";
test("winter roughness mask uses the local snowline and cannot whiten lowland rock",()=>{
  expect(winterSurface(400,11,false)).toEqual([0,0]);
  expect(winterSurface(90,Infinity,true)).toEqual([0,0]);
  expect(winterSurface(24,40,true)).toEqual([0,0]);
  expect(winterSurface(34,40,true)).toEqual([0,.5]);
  expect(winterSurface(46,40,true)).toEqual([1,1]);
  generate("dawn");
  const x=368184.5,z=-42153.5;
  expandAround({x,z});
  const high=terrain(x,z), masks=Array.from({length:130},(_,i)=>{
    const t=terrain(x,z+i);
    return winterSurface(t.h,t.snowline,!!t.massif);
  });
  expect(winterSurface(high.h,high.snowline,!!high.massif)).toEqual([1,1]);
  expect(masks.some(([snow,cold])=>snow>0&&snow<1&&cold>0)).toBe(true);
  expect(masks.some(([snow,cold])=>snow===0&&cold>0)).toBe(true);
},10000);
