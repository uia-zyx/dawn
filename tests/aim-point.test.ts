import {expect,test} from "vitest";
import {clampAimPoint} from "../src/config/aimPoint";
test("always-visible dot and targeting use one bounded viewport coordinate",()=>{
 expect(clampAimPoint(321,172,1080,720)).toEqual({x:321,y:172});
 expect(clampAimPoint(-50,999,320,480)).toEqual({x:0,y:480});
 expect(clampAimPoint(NaN,Infinity,800,600)).toEqual({x:400,y:300});
});
