import {expect,test} from "vitest";
import {naturalGroundRelief,reliefNoise} from "../src/config/groundRelief";
import {materialHeight,soilClods} from "../src/config/materialNormals";
const grass={h:2,edge:20,road:30,wet:false,forest:.2};
test("land surface has genuine world-space relief, stable at seams and bounded for movement",()=>{
  const vals=Array.from({length:32},(_,i)=>naturalGroundRelief(1027,32+i,50,grass,20,0));
  expect(Math.max(...vals)-Math.min(...vals)).toBeGreaterThan(.17);
  expect(Math.max(...vals.map(Math.abs))).toBeLessThan(.5);
  expect(Math.max(...vals.slice(1).map((v,i)=>Math.abs(v-vals[i])))).toBeLessThan(.41);
  expect(naturalGroundRelief(1027,32,50,grass,20,0)).toEqual(vals[0]);
  expect(reliefNoise(7,32,50,3,4)).toEqual(reliefNoise(7,32,50,3,4));
});
test("roads, foundations, water, camp and paths remain level",()=>{
  for(const g of [{...grass,road:2},{...grass,edge:-1},{...grass,surface:"asphalt"},{...grass,campPath:true}])
    expect(naturalGroundRelief(1,32,50,g,20,0)).toBe(0);
  expect(naturalGroundRelief(1,32,50,grass,2,0)).toBe(0);
  expect(naturalGroundRelief(1,32,50,grass,20,1)).toBe(0);
  expect(naturalGroundRelief(1,32,50,grass,20,0,true)).toBe(0);
});
test("soil clods are tiled, contoured and distinct from plain noise",()=>{
  const a=soilClods(.34,.21),b=soilClods(1.34,-.79);
  expect(a.cap).toBeCloseTo(b.cap,7);expect(a.shape).toBeCloseTo(b.shape,7);
  const h=Array.from({length:80},(_,i)=>materialHeight("soil",i/80,.27));
  expect(Math.max(...h)-Math.min(...h)).toBeGreaterThan(.22);
});
