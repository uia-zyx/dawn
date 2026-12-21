const clamp=(v:number)=>Math.max(0,Math.min(1,v));
export function valleyLight(hour:number,cloud:number){
  const sun=Math.max(0,Math.sin((hour-6)*Math.PI/12));
  const evening=Math.exp(-((hour-18.2)**2)/2.95);
  const morning=Math.exp(-((hour-7.15)**2)/1.92);
  const clear=1-clamp(cloud)*.76;
  const sunset=evening*clear;
  const warmth=clamp(sunset+morning*clear*.73);
  return {sun,sunset,warmth,dark:clamp((Math.abs(hour-12)-5.9)/2.05)};
}
