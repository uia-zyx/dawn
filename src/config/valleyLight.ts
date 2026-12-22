const clamp=(v:number)=>Math.max(0,Math.min(1,v));
export function valleyLight(hour:number,cloud:number){
  const sun=Math.max(0,Math.sin((hour-6)*Math.PI/12));
  const evening=Math.exp(-((hour-18.2)**2)/2.95);
  const morning=Math.exp(-((hour-8.0)**2)/3.2);
  const clear=1-clamp(cloud)*.76;
  const sunset=evening*clear;
  const warmth=clamp(sunset+morning*clear*.73);
  return {sun,sunset,warmth,dark:clamp((Math.abs(hour-12)-5.9)/2.05)};
}


// Orbit the light from east to west; retain a low moon/fill at night.
export function sunlightDirection(hour:number) {
  const turn=(hour-6)*Math.PI/12;
  const elevation=.24+.69*Math.max(0,Math.sin(turn));
  const azimuth=-1.05+2.10*Math.max(0,Math.min(1,(hour-6)/12));
  const planar=Math.cos(elevation);
  return {x:Math.sin(azimuth)*planar,y:-Math.sin(elevation),z:-Math.cos(azimuth)*planar};
}
