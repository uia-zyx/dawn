import {expect,test} from "vitest";
import {canopyFocus,canopyKeep,canopyReveal,canopyRevealGLSL,canopyThreshold,isCrownCard,setCanopyFocus} from "../src/config/canopyReveal";
import {cameraHeight,cameraDepth} from "../src/config/cameraView";
const norm=Math.hypot(cameraHeight,cameraDepth),up=cameraHeight/norm,forward=cameraDepth/norm;
const ray=(distance:number)=>({y:distance*up,z:distance*forward});
test("only actual canopy cards qualify, never grass, litter, wood or airborne leaves",()=>{
 expect(isCrownCard(0,.25,0,1.2)).toBe(true);
 expect(isCrownCard(1,.4,0,1.3)).toBe(false); // standing grass
 expect(isCrownCard(1,0,1,1.2)).toBe(false); // horizontal grass
 expect(isCrownCard(0,0,1,1.1)).toBe(false); // ground litter
 expect(isCrownCard(0,0,0,0)).toBe(false); // wood or airborne leaf
});
test("orthographic line of sight opens only in front of the hero, smoothly preserves the far canopy",()=>{
 for(const length of [.4,1,3,7,12]){const {y,z}=ray(length);
  expect(canopyKeep(0,y,z,true)).toBe(0);
  expect(canopyKeep(canopyReveal.inner,y,z,true)).toBeCloseTo(0);
  expect(canopyKeep((canopyReveal.inner+canopyReveal.outer)/2,y,z,true)).toBeCloseTo(.5);
  expect(canopyKeep(canopyReveal.outer+.001,y,z,true)).toBe(1);
  expect(canopyKeep(0,y,z,false)).toBe(1);expect(canopyKeep(0,y,z,true,false)).toBe(1);
  expect(canopyKeep(0,-y,-z,true)).toBe(1);
 }
 const near=ray(canopyReveal.minFront-.001);expect(canopyKeep(0,near.y,near.z,true)).toBe(1);
});
test("ordered 4-by-4 dither provides each of sixteen coverage steps, deterministic and seamless",()=>{
 const values=Array.from({length:16},(_,i)=>canopyThreshold(i%4,Math.floor(i/4)));
 expect(new Set(values).size).toBe(16);expect(values.every(n=>n>0&&n<1)).toBe(true);
 for(let k=0;k<=16;k++)expect(values.filter(v=>v<k/16).length).toBe(k);
 expect(canopyThreshold(-1,-1)).toBe(canopyThreshold(3,3));
 expect(canopyThreshold(41,76)).toBe(canopyThreshold(45,80));
});
test("focus is explicit and shader uses the exact tested radius constants",()=>{
 setCanopyFocus(1,2,3,false);expect(canopyFocus).toEqual({x:1,y:2,z:3,active:false});
 expect(canopyRevealGLSL).toContain(String(canopyReveal.inner));expect(canopyRevealGLSL).toContain(String(canopyReveal.outer));expect(canopyRevealGLSL).toContain("discard");
});
