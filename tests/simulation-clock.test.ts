import {expect,test} from "vitest";
import {SimulationClock,simulationStep,catchupSteps} from "../src/config/simulationClock";
test("simulation time and integrated walking distance are independent of frame rate",()=>{
  for(const fps of [12,15,20,25,30,40,60,90,120,144]){
    const clock=new SimulationClock();let duration=0,distance=0,steps=0;
    for(let i=0;i<fps*30;i++)clock.advance(1/fps,dt=>{steps++;duration+=dt;distance+=dt*4.7;});
    expect(steps).toBe(1800);expect(duration).toBeCloseTo(30,8);expect(distance).toBeCloseTo(141,8);
  }
});
test("irregular frame rate keeps the same simulation result and remainder",()=>{
 const clock=new SimulationClock();let time=0;
 const cadence=[.015,.083,.045,.009,.021,.027];
 for(let i=0;i<150;i++)for(const frame of cadence)clock.advance(frame,dt=>{time+=dt;});
 expect(Math.abs(time-150*cadence.reduce((n,x)=>n+x,0))).toBeLessThan(simulationStep+1e-8);
});
test("catch-up is bounded and pause/transition clears backlog",()=>{
 const clock=new SimulationClock();let steps=0;
 const advanced=clock.advance(60,()=>{steps++;});
 expect(advanced).toBeCloseTo(catchupSteps*simulationStep);expect(steps).toBe(catchupSteps);
 clock.advance(.12,()=>false);
 expect(clock.advance(0,()=>{throw Error("old backlog ran");})).toBe(0);
 clock.advance(.008,()=>{throw Error("premature step");});clock.reset();
 expect(clock.advance(.009,()=>{throw Error("backlog after pause");})).toBe(0);
 expect(clock.advance(Number.NaN,()=>{throw Error("invalid gap");})).toBe(0);
});
