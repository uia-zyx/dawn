import {test,expect} from "vitest";
import {fitSuspension,chassisLocal,potholeDepth,tireSupports} from "../src/config/suspension";
test("one pothole lowers only a wheel, tips hull toward the damaged corner",()=>{
  const dip=potholeDepth(.88);
  const fit=fitSuspension([0,-dip,0,0]);
  expect(dip).toBeGreaterThan(.1);
  expect(fit.average).toBeCloseTo(-dip/4);
  expect(fit.roll).toBeGreaterThan(0);
  expect(fit.pitch).toBeGreaterThan(0);
  const l=chassisLocal(-1,0,1.3,fit.pitch,fit.roll);
  const r=chassisLocal(1,0,-1.3,fit.pitch,fit.roll);
  expect(l.y).toBeLessThan(r.y);
});
test("support on a planar slope follows terrain without stretching chassis",()=>{
  const a=fitSuspension(tireSupports.map(([x,z])=>x*.12+z*.20) as [number,number,number,number]);
  expect(a.average).toBeCloseTo(0);
  expect(a.pitch).toBeCloseTo(-Math.atan(.2));
  expect(a.roll).toBeCloseTo(Math.atan(.12));
  const p=chassisLocal(.75,1.8,1.2,a.pitch,a.roll);
  expect(Math.hypot(p.x,p.y,p.z)).toBeCloseTo(Math.hypot(.75,1.8,1.2));
  expect(fitSuspension([0,0,0,0])).toEqual({average:0,pitch:-0,roll:0});
});
