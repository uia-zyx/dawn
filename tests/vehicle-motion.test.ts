import {expect,test} from "vitest";
import {SimulationClock} from "../src/config/simulationClock";
import {dampChassis,interpolateVehicle,smoothSpeedLimit,type VehiclePose} from "../src/config/vehicleMotion";
const pose=(z:number,angle=0,wheel=0):VehiclePose=>({x:0,z,vx:0,vz:12,steer:0,angle,wheel});
test("90, 120 and 144-Hz display interpolates fixed 60-Hz vehicle movement without duplicate/stepped poses",()=>{
 for(const fps of [90,120,144]){
  const clock=new SimulationClock();let prev=pose(0),cur=pose(0),last=0;
  let observed=0;
  for(let i=0;i<fps;i++){
   clock.advance(1/fps,dt=>{prev=cur;cur=pose(cur.z+12*dt);});
   const v=interpolateVehicle(prev,cur,clock.interpolationAlpha);
   if(i>2){expect(v.z-last).toBeCloseTo(12/fps,7);observed++;}
   last=v.z;
  }
  expect(observed).toBe(fps-3);expect(cur.z).toBeCloseTo(12);
 }
});
test("turn/wheel interpolation crosses wrapped 360 degrees in the short direction",()=>{
 const a=pose(0,Math.PI-.02,2*Math.PI-.03),b=pose(1,-Math.PI+.02,.03);
 const v=interpolateVehicle(a,b,.5);expect(v.angle).toBeCloseTo(Math.PI);
 expect(v.wheel).toBeCloseTo(2*Math.PI);expect(v.z).toBeCloseTo(.5);
});
test("wheel support change is not an instantaneous chassis rotation; the sprung mass settles",()=>{
 const start={y:0,pitch:0,roll:0},target={y:-.24,pitch:.16,roll:-.2};
 let p=dampChassis(start,target,1/60);
 expect(p.y).toBeGreaterThan(target.y);expect(p.pitch).toBeLessThan(target.pitch);
 expect(Math.abs(p.y-target.y)).toBeLessThanOrEqual(.180001);
 for(let i=0;i<60;i++)p=dampChassis(p,target,1/60);
 expect(p.y).toBeCloseTo(target.y,4);expect(p.pitch).toBeCloseTo(target.pitch,4);
});
test("mud and shore speed limits brake over time without teleport-like speed loss",()=>{
 let v=smoothSpeedLimit(18,3,25,1/60);
 expect(v).toBeGreaterThan(15);expect(v).toBeLessThan(18);
 for(let i=0;i<90;i++)v=smoothSpeedLimit(v,3,25,1/60);
 expect(v).toBeCloseTo(3,3);
 expect(smoothSpeedLimit(-20,25,25,1/60)).toBe(-10);
 expect(smoothSpeedLimit(30,25,25,1/60)).toBe(25);
});
