import {sunlightDirection} from "../src/config/valleyLight";
import {heightFogGLSL,heightFogWGSL} from "../src/engine/heightFogShader";
import {expect,test} from "vitest";
import {shaftStrength,shaftGroundSample,heightFogIntegral,heightFogProfile,localFogTransmission,shoreMistMask,MistGrid,mistGridSize,mistGridSpacing} from "../src/config/heightFog";
import {writeFileSync} from "node:fs";

test("analytic vertical integral agrees with numerical integration, including camera inside mist",()=>{
 let count=0,maxError=0;
 for(const base of [-.08,0,8,74])for(const scale of [.5,2.4,3.8,6.3])for(let a=-12;a<=120;a+=3)for(let b=-3;b<=75;b+=3){
   const y=a+base,z=b+base;
   // High-order Simpson approximation, independent from the closed form.
   const n=96,step=(z-y)/n;
   let sum=0;
   for(let i=0;i<=n;i++)sum+=(i===0||i===n?1:i%2?4:2)*Math.exp(-Math.max(0,y+i*step-base)/scale);
   const numerical=sum/(3*n),exact=heightFogIntegral(y,z,base,scale);
   maxError=Math.max(maxError,Math.abs(numerical-exact));count++;
   expect(exact).toBeGreaterThanOrEqual(0);expect(exact).toBeLessThanOrEqual(1);
   // Coarse numerical quadrature around a short steep density transition
   // has limited precision; the closed-form remains bounded at any scale.
   expect(Math.abs(numerical-exact)).toBeLessThan(.009);
 }
 const dawn=heightFogProfile(6.75,.004,.15,0),dusk=heightFogProfile(18.45,.004,.15,0),day=heightFogProfile(12,.004,.15,0);
 const coast=(h:number,q:typeof dawn)=>localFogTransmission(h,46,.739,0,1,q);
 const inland=(h:number,q:typeof dawn)=>localFogTransmission(h,46,.739,0,0,q);
 expect(coast(0,dawn)).toBeLessThan(inland(0,dawn)-.3);
 expect(coast(0,dusk)).toBeLessThan(coast(0,day)-.3);
 expect(coast(10,dawn)).toBeGreaterThan(.93);
 expect(inland(0,day)).toBeGreaterThan(.95);
 expect(shoreMistMask(-2)).toBe(1);expect(shoreMistMask(35)).toBe(0);
 if(process.env.DAWN_FOG_AUDIT)writeFileSync(process.env.DAWN_FOG_AUDIT,JSON.stringify({count,maxError,coastalTransmissionAtGround:{morning:coast(0,dawn),evening:coast(0,dusk),midday:coast(0,day),inlandMorning:inland(0,dawn),roofMorning:coast(10,dawn)}},null,2)+"\n");
});
test("local river atlas shifts in world coordinates, not screen space; only new strips sampled",()=>{
 const g=new MistGrid(),fn=(x:number,z:number)=>Math.abs(x+z*.2)-4;
 expect(g.update(0,0,"a",fn)).toBe(4096);
 expect(g.update(19,19,"a",fn)).toBe(0);
 expect(g.update(20,0,"a",fn)).toBe(512);
 for(let j=0;j<mistGridSize;j++)for(let i=0;i<mistGridSize;i++){
   const expected=Math.round(shoreMistMask(fn(g.originX+(i+.5)*mistGridSpacing,g.originZ+(j+.5)*mistGridSpacing))*255);
   expect(g.data[(j*mistGridSize+i)*4]).toBe(expected);
 }
 expect(g.update(20,0,"b",fn)).toBe(4096);
 expect(g.update(1e6,-1e6,"b",fn)).toBe(4096);
});

test("shore masks use explicit level zero in both backends, including divergent fragment depth",()=>{
  expect(heightFogGLSL).toContain("textureLod(dawnMistShore");
  expect(heightFogGLSL).not.toContain("texture2D(dawnMistShore");
  expect(heightFogWGSL).toContain("textureSampleLevel(dawnMistShore");
});

test("high-quality shafts track real sun direction, fog and weather without leaking at night",()=>{
  // Direction projection is independent of camera or map recentering.
  for(const hour of [6.8,9,12,16,18.1]){
    const dir=sunlightDirection(hour);
    const ground=shaftGroundSample(34,81,4,dir);
    const ray=Math.hypot(ground.x-34,ground.z-81);
    expect(ray).toBeGreaterThan(0);
    expect(ray).toBeLessThan(20);
    const t=shaftStrength(hour,0,0,0,true);
    expect(t).toBeGreaterThan(0);expect(t).toBeLessThanOrEqual(1);
    expect(shaftStrength(hour,.95,1,1,true)).toBeLessThan(t*.3);
  }
  expect(shaftStrength(1,0,0,0,true)).toBe(0);
  expect(shaftStrength(6.75,0,0,0,false)).toBe(0);
  expect(heightFogProfile(6.75,.004,.15,0,true).lowDensity).toBeGreaterThan(heightFogProfile(6.75,.004,.15,0).lowDensity);
  expect(heightFogGLSL).toContain("textureLod(dawnMistCanopy");
  expect(heightFogWGSL).toContain("textureSampleLevel(dawnMistCanopy");
});
