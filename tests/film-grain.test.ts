import {expect,test} from "vitest";
import {filmGrainIntensity,parseFilmGrain} from "../src/config/filmGrain";
test("film grain is subtle, scalable and more visible in cinematic shots",()=>{
 for(const profile of ["low","medium","high"] as const){
   expect(filmGrainIntensity(profile,false)).toBeGreaterThan(0);
   expect(filmGrainIntensity(profile,true)).toBeGreaterThan(filmGrainIntensity(profile,false));
   expect(filmGrainIntensity(profile,true)).toBeLessThan(16);
 }
 expect(filmGrainIntensity("low",false)).toBeLessThan(filmGrainIntensity("high",false));
 expect(parseFilmGrain(null)).toBe(true);
 expect(parseFilmGrain("false")).toBe(false);
});
