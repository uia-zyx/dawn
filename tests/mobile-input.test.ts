import {expect,test} from "vitest";
import {mobileDevice,touchVector} from "../src/config/mobile";
import {resetTouchInput,touchInput} from "../src/systems/touchInput";
import {graphicsProfile} from "../src/config/graphicsPresets";
test("touch joystick honours dead zone, direction, analogue strength and normalized diagonal",()=>{
 expect(touchVector(4,-2,50)).toEqual({x:0,y:0});
 expect(touchVector(0,-50,50)).toEqual({x:0,y:-1});
 const d=touchVector(80,80,40);
 expect(Math.hypot(d.x,d.y)).toBeCloseTo(1);
 expect(d.x).toBeCloseTo(d.y);
 expect(touchVector(-25,0,50).x).toBeCloseTo(-(.5-.13)/.87);
 expect(touchVector(1,2,0).x).toBeGreaterThan(0);
});
test("mobile auto uses lightweight profile while explicit desktop or mobile quality stays selectable",()=>{
 expect(mobileDevice(true,5,430)).toBe(true);
 expect(mobileDevice(false,0,430)).toBe(false);
 expect(mobileDevice(false,10,1080)).toBe(false);
 expect(graphicsProfile("auto",false,true).active).toBe("low");
 expect(graphicsProfile("high",false,true).active).toBe("high");
});
test("cancellation resets every owned touch state",()=>{
 Object.assign(touchInput,{active:true,x:1,y:-1,run:true,crouch:true,brake:true,firing:true});
 resetTouchInput();
 expect(touchInput).toEqual({active:false,x:0,y:0,run:false,crouch:false,brake:false,firing:false});
});
