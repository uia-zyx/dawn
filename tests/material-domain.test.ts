import {expect,test} from "vitest";
import {materialDomain} from "../src/config/materialDomain";
import {materialHeight,materialNormalLayers} from "../src/config/materialNormals";
import {vegetationCover,vegetationPalette} from "../src/engine/surfacePalette";
import {gameplayFogDensity,weatherTypes} from "../src/config/weather";
import {heightFogProfile,localFogTransmission} from "../src/config/heightFog";
import {writeFileSync} from "node:fs";
let state=0x9ca4791;
const rand=()=>((state=(Math.imul(state,1664525)+1013904223)|0)>>>0)/4294967296;
test("continuous aperiodic UV and pigment over a 1000km map",()=>{
 let maxDelta=0,minJac=10,displacement=0;
 for(let i=0;i<40000;i++){
  const x=(rand()-.5)*1e6,z=(rand()-.5)*1e6;
  const a=materialDomain(x,z),b=materialDomain(x+.002,z),c=materialDomain(x,z+.002);
  const ax=(b.x-a.x)/.002,az=(b.z-a.z)/.002,bx=(c.x-a.x)/.002,bz=(c.z-a.z)/.002;
  const jac=ax*bz-az*bx;minJac=Math.min(minJac,jac);
  maxDelta=Math.max(maxDelta,Math.hypot(b.x-a.x,b.z-a.z),Math.hypot(c.x-a.x,c.z-a.z));
  displacement=Math.max(displacement,Math.abs(a.x-x),Math.abs(a.z-z));
  if(!Number.isFinite(a.x+a.z+a.tone)||a.tone<0||a.tone>1||jac<=.05)throw Error(JSON.stringify({x,z,jac,a}));
 }
 expect(maxDelta).toBeLessThan(.004);expect(displacement).toBeLessThan(2.375);
 console.log("material continuity", {count:40000,maxDelta,minJac,displacement});
});
test("former atlas-period translations no longer reproduce matching relief",()=>{
 const results:Record<string,{before:number;after:number}>={};
 for(const layer of materialNormalLayers.slice(0,7)){
  let before=0,after=0;const rate=.77,scale=(.819**2+.574**2)*rate;
  const dx=.819/scale,dz=-.574/scale;
  const val=(x:number,z:number)=>materialHeight(layer,(x*.819-z*.574)*rate,(x*.574+z*.819)*rate);
  for(let i=0;i<1400;i++){
   const x=(rand()-.5)*120000,z=(rand()-.5)*120000;
   const a=materialDomain(x,z),b=materialDomain(x+dx,z+dz);
   before+=Math.abs(val(x,z)-val(x+dx,z+dz));
   after+=Math.abs(val(a.x,a.z)-val(b.x,b.z));
  }
  results[layer]={before:before/1400,after:after/1400};
  expect(results[layer].before).toBeLessThan(1e-8);
  expect(results[layer].after).toBeGreaterThan(.017);
 }
 console.log("relief repeat mean absolute delta",results);
 if(process.env.DAWN_MATERIAL_AUDIT)writeFileSync(process.env.DAWN_MATERIAL_AUDIT,JSON.stringify(results,null,2));
});
test("matching terrain and card palette after atlas pigment, no full-screen grey swamp",()=>{
 let maxError=0;
 for(const kind of ["open","forest","shore","marsh"] as const)for(let i=0;i<=100;i++){
  const t={edge:9,road:20,h:1,wet:kind==="marsh",forest:kind==="forest"?.5:0,patch:i/50-1};
  const cover=vegetationCover(t,kind),p=vegetationPalette(t,kind,cover);
  for(const shift of [0,8,16]){
   const ground=(p.ground>>shift)&255,mat=(p.mat>>shift)&255;
   maxError=Math.max(maxError,Math.abs(ground-mat*.82));
  }
 }
 expect(maxError).toBeLessThan(12);
 const d=gameplayFogDensity(0,3);
 expect(d).toBeLessThan(weatherTypes[3].fog*.6);
 expect(gameplayFogDensity(3,3)).toBeGreaterThan(d);
 const transmission=(density:number)=>Math.exp(-((46*density)**2))*localFogTransmission(0,46,.739,0,.2,heightFogProfile(9,density,.5,0));
 expect(transmission(d)).toBeGreaterThan(transmission(.022)+.25);
 expect(transmission(d)).toBeGreaterThan(.60);
 console.log("palette max rgb delta",maxError,"marsh optical transmittance",transmission(.022),transmission(d));
});
