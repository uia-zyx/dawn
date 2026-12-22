import {test,expect} from "vitest";
import {stampContact,canopyProjection} from "../src/config/contactField";
test("contact shadow smoothly fades outside footprint and overlapping sources stay bounded",()=>{
  const size=64,span=32,f=new Float32Array(size*size);
  const footprint={x:16,z:16,rx:3,rz:2,falloff:3,strength:.70,rect:true};
  stampContact(f,size,span,0,0,footprint);
  expect(f[32*size+32]).toBeCloseTo(.70);
  expect(f[32*size+40]).toBeLessThan(.7);
  expect(f[32*size+47]).toBe(0);
  for(let i=0;i<5;i++)stampContact(f,size,span,0,0,footprint);
  expect(Math.max(...f)).toBeLessThan(.92);
});
test("canopy cast follows the actual direction and has multiple soft lobes",()=>{
  const p=canopyProjection(10,20,5,1.8,{x:.6,y:-.8,z:-.2},.8);
  expect(p).toHaveLength(3);
  expect(p[0].x).toBeGreaterThan(10);
  expect(p[0].z).toBeLessThan(20);
  expect(p[0].rx).toBeGreaterThan(p[1].rx);
  expect(canopyProjection(10,20,5,1.8,{x:0,y:-1,z:0},.8)[0].x).toBe(10);
});
