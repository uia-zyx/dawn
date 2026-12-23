import {expect,test} from "vitest";
import {fieldRowProfile,fieldRidge,type Field} from "../src/engine/scenery";
import {materialHeight} from "../src/config/materialNormals";
import {sunlightDirection} from "../src/config/valleyLight";
import {outdoorEnergy} from "../src/config/physicalLighting";
const field:Field={x:32,z:32,halfX:24,halfZ:22,crop:"stubble",vertical:true};
test("plough ridges are physical and smoothly disappear at field borders",()=>{
 const xs=Array.from({length:80},(_,i)=>field.x-10+i*.25);
 const heights=xs.map(x=>fieldRidge(field,x,field.z));
 expect(Math.max(...heights)-Math.min(...heights)).toBeGreaterThan(.09);
 expect(Math.max(...heights.map(Math.abs))).toBeLessThan(.056);
 expect(fieldRidge(field,field.x+field.halfX,field.z)).toBe(0);
 expect(fieldRidge(field,field.x+field.halfX+.1,field.z)).toBe(0);
 expect(Math.abs(fieldRidge(field,field.x+field.halfX-.15,field.z))).toBeLessThan(.001);
 expect(fieldRowProfile(field,30,30)).toBeGreaterThanOrEqual(0);
});
test("organic turf microheight is deterministic, periodic and not uniform",()=>{
 const h=Array.from({length:100},(_,i)=>materialHeight("turf",i/100,.29));
 expect(Math.max(...h)-Math.min(...h)).toBeGreaterThan(.17);
 expect(materialHeight("turf",.33,.67)).toBeCloseTo(materialHeight("turf",1.33,-.33),7);
});
test("golden hour casts longer directional shadows without excessive nocturnal lighting",()=>{
 expect(Math.abs(sunlightDirection(18.05).y)).toBeLessThan(Math.abs(sunlightDirection(12).y)*.4);
 const noon=outdoorEnergy(12,0,1),rain=outdoorEnergy(12,1,.6),night=outdoorEnergy(0,0,1);
 expect(noon.key).toBeGreaterThan(2.5);expect(rain.key).toBeLessThan(noon.key*.55);expect(night.key).toBeLessThan(noon.key*.1);
});
