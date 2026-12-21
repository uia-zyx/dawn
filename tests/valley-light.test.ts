import { expect,test } from "vitest";
import { valleyLight } from "../src/config/valleyLight";
test("sunset is warm in clear weather, muted by storms, and not a permanent filter",()=>{
  expect(valleyLight(18.2,0).sunset).toBeGreaterThan(.9);
  expect(valleyLight(18.2,1).sunset).toBeLessThan(.3);
  expect(valleyLight(12,0).warmth).toBeLessThan(.02);
  expect(valleyLight(0,0).dark).toBe(1);
});
