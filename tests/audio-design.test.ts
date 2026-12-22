import {expect,test} from "vitest";
import {acousticMix,audioThreat,musicMood,score,midi,selectFootSurface,strideDistance,distanceGain} from "../src/config/audioDesign";
test("weather, terrain, and shelter change the acoustic mix",()=>{
 const woods=acousticMix("forest",0,0,false,false,false);
 const storm=acousticMix("forest",1,1,false,false,false);
 expect(storm.rain).toBeGreaterThan(woods.rain);expect(storm.wind).toBeGreaterThan(woods.wind);
 expect(storm.nature).toBeLessThan(woods.nature);
 expect(acousticMix("shore",0,0,false,false,false).water).toBeGreaterThan(woods.water);
 expect(acousticMix("forest",1,1,false,true,false).rain).toBeLessThan(storm.rain);
 expect(acousticMix("city",0,0,false,false,true).cutoff).toBeLessThan(woods.cutoff);
});
test("music changes harmonically, threat hysteresis avoids oscillating, peaceful phase stable",()=>{
 expect(musicMood(true,false,1,"danger")).toBe("peace");
 expect(musicMood(false,false,audioThreat(4,0,100),"wander")).toBe("danger");
 expect(musicMood(false,false,.4,"danger")).toBe("danger");
 expect(musicMood(false,true,.1,"danger")).toBe("shelter");
 expect(score.peace.chords).not.toEqual(score.wander.chords);
 expect(score.danger.bpm).toBeGreaterThan(score.shelter.bpm);
 expect(midi(69)).toBeCloseTo(440);expect(distanceGain(28,28)).toBe(0);
});
test("distinct surfaces and movement cadence",()=>{
 const t={edge:9,road:14};
 expect(selectFootSurface(t,"forest",false,0)).toBe("grass");
 expect(selectFootSurface(t,"snow",false,0)).toBe("snow");
 expect(selectFootSurface(t,"open",false,.6)).toBe("mud");
 expect(selectFootSurface({...t,road:1},"city",false,0)).toBe("pavement");
 expect(selectFootSurface(t,"city",true,0)).toBe("floor");
 expect(selectFootSurface({...t,edge:-1},"shore",false,0)).toBe("water");
 expect(strideDistance(true,false,false)).toBeGreaterThan(strideDistance(false,true,false));
});
