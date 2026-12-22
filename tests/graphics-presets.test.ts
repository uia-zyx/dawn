import {expect,test} from "vitest";
import {graphicsProfile,parseGraphicsPreset,nextResolution,frameSummary} from "../src/config/graphicsPresets";
test("graphics preset uses appropriate automatic renderer, actual LOD and budgets",()=>{
 expect(graphicsProfile("auto",true).active).toBe("low");
 expect(graphicsProfile("auto",false).active).toBe("medium");
 expect(graphicsProfile("medium",true)).toMatchObject({lowDetail:false,shadowSize:1024});
 expect(graphicsProfile("low",false).lowDetail).toBe(true);
 expect(graphicsProfile("high",true).shadowSize).toBe(2048);
 expect(parseGraphicsPreset("unknown")).toBe("auto");
 for(const preset of ["low","medium","high"] as const){
  const profile=graphicsProfile(preset,false);
  let r:number=profile.start;
  for(let i=0;i<30;i++)r=nextResolution(r,.09,profile);
  expect(r).toBe(profile.min);
  for(let i=0;i<30;i++)r=nextResolution(r,.009,profile);
  expect(r).toBe(profile.max);
 }
});
test("frame diagnostics reports actual frame intervals, not a fictional GPU benchmark",()=>{
 expect(frameSummary([.02,.02,.02,.02,.1])).toMatchObject({meanMs:36,p95Ms:100,frames:5});
 expect(frameSummary([]).fps).toBe(0);
});
