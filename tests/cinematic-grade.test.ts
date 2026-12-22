import {expect,test} from "vitest";
import {cinematicGrade} from "../src/config/cinematicGrade";
test("grade changes with day/weather without applying a permanent warm filter",()=>{
 const day=cinematicGrade(12,0),dusk=cinematicGrade(18.2,0),rain=cinematicGrade(12,1),night=cinematicGrade(0,0);
 expect(dusk.highlightDensity).toBeGreaterThan(day.highlightDensity+10);
 expect(dusk.highlightHue).toBeLessThan(day.highlightHue);
 expect(rain.contrast).toBeLessThan(day.contrast);
 expect(rain.saturation).toBeLessThan(day.saturation);
 expect(night.shadowHue).toBeGreaterThan(day.shadowHue);
 for(let h=0;h<24;h++)for(const c of [0,.5,1]){
  const m=cinematicGrade(h,c);expect(m.contrast).toBeGreaterThan(.98);
  expect(m.contrast).toBeLessThan(1.19);expect(m.exposureAdjustment).toBeLessThan(1.1);
 }
});
