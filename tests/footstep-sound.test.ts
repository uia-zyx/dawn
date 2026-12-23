import {test,expect} from "vitest";
import {footSampleRate,footVariantCount,renderFootstep,footPlayback} from "../src/config/footstepSound";
import {selectFootSurface,type FootSurface} from "../src/config/audioDesign";
const surfaces:FootSurface[]=["pavement","floor","grass","earth","gravel","mud","snow","water"];
const measure=(s:Float32Array)=>{let energy=0,peak=0,diff=0;for(let i=0;i<s.length;i++){energy+=s[i]*s[i];peak=Math.max(peak,Math.abs(s[i]));if(i)diff+=(s[i]-s[i-1])**2;}
return {rms:Math.sqrt(energy/s.length),peak,texture:diff/Math.max(1e-10,energy)};};
test("96 original footsteps are finite, transient, distinct and softly gated",()=>{
 const signatures=new Set<string>();
 for(const kind of surfaces)for(let variant=0;variant<footVariantCount;variant++){
  const p=renderFootstep(kind,variant),m=measure(p);
  expect(p.length/footSampleRate).toBeGreaterThan(.1);
  expect(p.length/footSampleRate).toBeLessThan(.4);
  expect(m.peak).toBeGreaterThan(.15);
  expect(m.peak).toBeLessThan(.85);
  expect(m.rms).toBeGreaterThan(.015);
  expect(m.rms).toBeLessThan(.4);
  expect(p.at(-1)).toBeCloseTo(0);
  expect(Number.isFinite(m.texture)).toBe(true);
  signatures.add(p.slice(310,320).join());
 }
 expect(signatures.size).toBe(surfaces.length*footVariantCount);
 expect(renderFootstep("grass",3)).toEqual(renderFootstep("grass",3));
});
test("surface and weight are audible differences, not aliases",()=>{
 expect(measure(renderFootstep("gravel",5)).texture).toBeGreaterThan(measure(renderFootstep("mud",5)).texture);
 expect(measure(renderFootstep("grass",5)).texture).toBeGreaterThan(measure(renderFootstep("floor",5)).texture);
 expect(footPlayback(true,false,.5).gain).toBeGreaterThan(footPlayback(false,false,.5).gain);
 expect(footPlayback(false,true,.5).gain).toBeLessThan(footPlayback(false,false,.5).gain);
 expect(selectFootSurface({edge:9,road:9,campPath:true},"open",false,0)).toBe("earth");
 expect(selectFootSurface({edge:9,road:9,cover:.15},"forest",false,0)).toBe("earth");
 expect(selectFootSurface({edge:9,road:9,cover:.8},"forest",false,0)).toBe("grass");
});

import {bakedFootstep} from "../src/config/footstepBank";
test("runtime bank exactly matches original synthesis to 16-bit quantization",()=>{
 for(const surface of surfaces)for(const variant of [0,5,11]){
   const pcm=renderFootstep(surface,variant),baked=bakedFootstep(surface,variant);
   expect(baked.length).toBe(pcm.length);
   let max=0;for(let i=0;i<pcm.length;i++)max=Math.max(max,Math.abs(pcm[i]-baked[i]));
   expect(max).toBeLessThan(1/32767);
 }
},30000);
