import {expect,test} from "vitest";
import {canRescuePet,leavingCamp,storyPetName} from "../src/config/petStory";
test("named dog joins in the camp escape beat without an extra compulsory quest",()=>{
  expect(storyPetName).toBe("Барс");
  expect(leavingCamp(4,false)).toBe(true);
  for(const stage of [0,1,2,3,5,6])expect(leavingCamp(stage,false)).toBe(false);
  expect(leavingCamp(4,true)).toBe(false);
});
test("legacy campaign rescue is optional, never available in peaceful city or after adoption",()=>{
  expect(canRescuePet(null,false,false)).toBe(true);
  expect(canRescuePet({step:6},false,false)).toBe(true);
  for(const step of [0,1,2,3,4])expect(canRescuePet({step},false,false)).toBe(false);
  expect(canRescuePet({step:5},false,true)).toBe(false);
  expect(canRescuePet(null,true,false)).toBe(false);
});
