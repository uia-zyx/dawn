import {localPrecipitation} from "../engine/biomes";
import {weatherTypes} from "./weather";

/** Weather temperature uses the same formula on scene restore and every
 * simulation tick. The settled initial cold front must not inherit another
 * session's air temperature or a daytime value from another altitude. */
export function weatherAir(dayTime:number,height:number,coldFront:number,localCold:number){
 return Math.round(9 + 6*Math.cos(((dayTime-14)*Math.PI)/12)
  -Math.max(0,height)*.075-coldFront*14-localCold*12);
}
export function coldFrontTarget(mountain:boolean,front:number){
 return Number(mountain&&front===2);
}
export function settledWeather(front:number,mountain:boolean,dayTime:number,height:number,localCold:number,localFog:boolean){
 const cold=coldFrontTarget(mountain,front);
 const air=weatherAir(dayTime,height,cold,localCold);
 const index=localPrecipitation(front,mountain,air,localFog);
 const weather=weatherTypes[index]??weatherTypes[0];
 return {index,air,cold,light:weather.light,storm:Number(index===4),
  rain:Number(index===1||index===4),snow:Number(index===2),
  rgb:[(weather.color>>16&255)/255,(weather.color>>8&255)/255,(weather.color&255)/255]};
}

/** One daylight scale for restored and simulated weather; lightning remains
 * additive exactly as in the original gameplay weather step. */
export function weatherFogScale(hour:number,lightning:number){
 const daylight=Math.max(.08,Math.min(1,Math.sin(((hour-6)/24)*Math.PI*2)*1.4));
 return .12+daylight*.88+lightning*.6;
}
