import {expect,test} from "vitest";
import {transferFuel} from "../src/config/fuelTransfer";
test("loose liters fill the exact space and don't use a sealed canister unnecessarily",()=>{
  const result=transferFuel(50,84,12,1);
  expect(result.amount).toBe(8);
  expect(result.tankPercent).toBe(100);
  expect(result.reserve).toBe(4);
  expect(result.canisters).toBe(1);
});
test("opening a canister preserves excess liters; a full tank does not consume any",()=>{
  const result=transferFuel(60,90,2,1);
  expect(result.amount).toBe(6);
  expect(result.reserve).toBe(26);
  expect(result.canisters).toBe(0);
  expect(transferFuel(50,100,2,1)).toEqual({amount:0,tankPercent:100,reserve:2,canisters:1});
});
