import {expect,test} from "vitest";
import {birdActivity,birdInterval,birdMotif,birdMotifs,renderBirdPhrase,birdBufferRate} from "../src/config/birdSong";
import type {AcousticPlace} from "../src/config/audioDesign";
const places:AcousticPlace[]=["city","forest","marsh","shore","open","rock","snow"];
const rate=(p:AcousticPlace,h:number,rain=0,storm=0,inside=false,car=false,danger=0)=>birdActivity(p,h,rain,storm,inside,car,danger);
test("time, weather and biome vary the chorus continuously and quieten interiors",()=>{
 for(const p of places){
   expect(rate(p,6.6)).toBeGreaterThan(rate(p,12)*2);
   expect(rate(p,18.3)).toBeGreaterThan(rate(p,12)*2);
   expect(rate(p,0)).toEqual(0);
   expect(rate(p,6.6,1,1)).toBeLessThan(rate(p,6.6)*.01);
   expect(rate(p,6.6,0,0,true)).toBeLessThan(rate(p,6.6)*.2);
   expect(rate(p,6.6,0,0,false,true)).toBeLessThan(rate(p,6.6)*.4);
   expect(rate(p,6.6,0,0,false,false,1)).toBeLessThan(rate(p,6.6)*.1);
 }
 expect(rate("forest",6.6)).toBeGreaterThan(rate("city",6.6)*4);
 expect(rate("shore",18.3)).toBeGreaterThan(rate("snow",18.3)*10);
 expect(birdInterval(1,.5)).toBeLessThan(birdInterval(.1,.5));
 let cases=0;
 for(const p of places)for(let h=0;h<24;h+=.5)for(let wet=0;wet<=1;wet+=.25)for(let storm=0;storm<=1;storm+=.25){
   const a=rate(p,h,wet,storm);
   expect(a).toBeGreaterThanOrEqual(0);expect(a).toBeLessThanOrEqual(1);
   expect(birdInterval(a,.5)).toBeGreaterThan(3);cases++;
 }
 expect(cases).toEqual(8400);
});
test("40 cached motif variants have distinct, finite, safely bounded PCM with syllable gaps and smooth endpoints",()=>{
 let count=0,maxPeak=0,minRms=1,totalFrames=0;
 for(const kind of birdMotifs)for(let v=0;v<8;v++){
   const pcm=renderBirdPhrase(kind,v),repeat=renderBirdPhrase(kind,v);
   expect(pcm.length===repeat.length&&pcm.every((x,i)=>x===repeat[i])).toBe(true);
   expect(pcm.length).toBeGreaterThan(birdBufferRate*.45);
   expect(pcm.length).toBeLessThan(birdBufferRate*1.1);
   let energy=0,peak=0,quiet=0;
   for(const a of pcm){
     energy+=a*a;peak=Math.max(peak,Math.abs(a));quiet+=Number(a===0);
   }
   expect(Number.isFinite(energy)).toBe(true);
   const rms=Math.sqrt(energy/pcm.length);
   expect(rms).toBeGreaterThan(.04);expect(peak).toBeLessThan(.95);
   expect(quiet/pcm.length).toBeGreaterThan(.15);
   expect(pcm[0]).toBe(0);expect(pcm[pcm.length-1]).toBe(0);
   const alternate=renderBirdPhrase(kind,v+1);expect(pcm.length===alternate.length&&pcm.every((x,i)=>x===alternate[i])).toBe(false);
   count++;maxPeak=Math.max(maxPeak,peak);minRms=Math.min(minRms,rms);totalFrames+=pcm.length;
 }
 console.log({count,maxPeak,minRms,totalFrames});
 expect(count).toBe(40);
 expect(new Set(places.flatMap(p=>Array.from({length:6},(_,i)=>birdMotif(p,i)))).size).toEqual(birdMotifs.length);
});
