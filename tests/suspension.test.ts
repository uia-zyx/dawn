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

import {attachedWheel,nominalHubHeight,tireRadius,springDroop,springCompression} from "../src/config/suspension";
test("intact wheel follows tilted hull instead of an independent flat-world axle",()=>{
  let contacts=0,poses=0;
  for(let yaw=0;yaw<Math.PI*2;yaw+=.15)for(const slope of [-.35,-.18,0,.18,.35])
    for(const grade of [-.36,-.16,0,.16,.36]){
      const car={x:100,z:200,angle:yaw},c=Math.cos(yaw),s=Math.sin(yaw);
      const ground=(x:number,z:number)=>12+(c*(x-car.x)-s*(z-car.z))*slope+(s*(x-car.x)+c*(z-car.z))*grade;
      const fit={y:12,...fitSuspension(tireSupports.map(([x,z])=>slope*x+grade*z) as [number,number,number,number])};
      for(const [side,axle] of tireSupports){
        const w=attachedWheel(car,fit,side,axle,0,ground,0),m=chassisLocal(side,nominalHubHeight,axle,fit.pitch,fit.roll);
        expect(w.x).toBeCloseTo(car.x+c*m.x+s*m.z,8);
        expect(w.z).toBeCloseTo(car.z-s*m.x+c*m.z,8);
        expect(w.y-w.mountY).toBeGreaterThanOrEqual(-springDroop-1e-8);
        expect(w.y-w.mountY).toBeLessThanOrEqual(springCompression+1e-8);
        if(w.grounded){expect(w.y-w.ground).toBeCloseTo(tireRadius,7);contacts++;}
        poses++;
      }
    }
  expect(contacts/poses).toBeGreaterThan(.9);
});
test("sharp ledges and chassis lag cannot tear an intact wheel off",()=>{
 const car={x:0,z:0,angle:.7}, fit={y:5,pitch:-.39,roll:.42};
 for(const [side,axle] of tireSupports)for(const height of [-60,-1,5,50]){
  const wheel=attachedWheel(car,fit,side,axle,.8,()=>height,0);
  expect(Math.abs(wheel.y-wheel.mountY)).toBeLessThanOrEqual(.241);
  expect(Number.isFinite(wheel.x+wheel.z+wheel.y)).toBe(true);
 }
});
