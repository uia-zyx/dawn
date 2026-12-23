import {expect,test} from "vitest";
import {weatherAir,coldFrontTarget,settledWeather} from "../src/config/weatherState";
import {weatherTypes} from "../src/config/weather";
import {localPrecipitation} from "../src/engine/biomes";
import {rainVisualProfile} from "../src/config/rainSurface";

test("restored weather starts settled, not inherited from previous session",()=>{
 const storm=settledWeather(4,false,13.1,0,0,false),clear=settledWeather(0,false,13.1,0,0,false);
 expect(storm).toMatchObject({index:4,storm:1,rain:1,snow:0,cold:0,light:.56});
 expect(clear).toMatchObject({index:0,storm:0,rain:0,snow:0,cold:0,light:1});
 expect(rainVisualProfile(storm.rain,storm.storm,false,false)).toMatchObject({wind:6,coverage:1,active:true});
 const rain=settledWeather(1,false,13.1,0,0,false);
 expect(rain).toMatchObject({index:1,storm:0,rain:1,snow:0,cold:0,light:.72});
 expect(rainVisualProfile(rain.rain,rain.storm,false,false)).toMatchObject({wind:2.2,coverage:.76});
 expect(settledWeather(2,true,13.1,12,1,false)).toMatchObject({index:2,storm:0,rain:0,snow:1,cold:1,light:.88});
 expect(settledWeather(2,false,13.1,0,0,false)).toMatchObject({index:1,storm:0,rain:1,snow:0,cold:0,light:.72});
 expect(settledWeather(0,false,8,0,0,true)).toMatchObject({index:3,storm:0,rain:0,snow:0,cold:0,light:.8});
});
test("weather restore agrees with the established step formula across fronts, altitudes, time and local fog",()=>{
 let cases=0; const errors:string[]=[];
 for(let front=0;front<5;front++)for(const mountain of [false,true])for(const fog of [false,true])
 for(const height of [-1,0,8.5,35,180])for(const cold of [0,.5,1])for(let h=0;h<24;h++){
  const initial=settledWeather(front,mountain,h,height,cold,fog);
  const old=Number(mountain&&front===2);
  const air=Math.round(9+6*Math.cos((h-14)*Math.PI/12)-Math.max(0,height)*.075-old*14-cold*12);
  const index=localPrecipitation(front,mountain,air,fog),rgb=[16,8,0].map(shift=>(weatherTypes[index].color>>shift&255)/255);
  cases++;
  if(coldFrontTarget(mountain,front)!==old||initial.air!==air||weatherAir(h,height,initial.cold,cold)!==air
     ||initial.index!==index||initial.light!==weatherTypes[index].light||initial.rgb.some((v,i)=>v!==rgb[i])){
   if(errors.length<10)errors.push(JSON.stringify({front,mountain,fog,height,cold,h,initial,index,air,rgb}));
  }
 }
 expect(cases).toBe(7200);expect(errors).toEqual([]);
});
