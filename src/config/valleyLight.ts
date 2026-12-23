const clamp=(v:number)=>Math.max(0,Math.min(1,v));
export function valleyLight(hour:number,cloud:number){
  const sun=Math.max(0,Math.sin((hour-6)*Math.PI/12));
  const evening=Math.exp(-((hour-18.2)**2)/2.95);
  const morning=Math.exp(-((hour-6.95)**2)/4.3);
  const clear=1-clamp(cloud)*.76;
  const sunset=evening*clear;
  const sunrise=morning*clear*.88;
  const warmth=clamp(sunset+sunrise);
  return {sun,sunset,sunrise,warmth,dark:clamp((Math.abs(hour-12)-5.9)/2.05)};
}


/** Clock distance for visual caches which would otherwise see 23:59 ->
 * 00:01 as a 24-hour jump. Out-of-range initial sentinels keep their usual
 * distance, so they cannot suppress the first update. */
export function hourDistance(a:number,b:number) {
  const delta=Math.abs(a-b);
  return a>=0&&a<=24&&b>=0&&b<=24?Math.min(delta,24-delta):delta;
}

// Orbit the daytime light east to west; the retained cool night key follows
// a continuous art-directed arc. Preserve the existing dawn/dusk direction.
export function sunlightDirection(hour:number) {
  const h=hour>=0&&hour<24?hour:((hour%24)+24)%24;
  const turn=(h-6)*Math.PI/12;
  const elevation=.17+.78*Math.max(0,Math.sin(turn));
  let azimuth=-1.05+2.10*Math.max(0,Math.min(1,(h-6)/12));
  if(h>21||h<3){
    // The light still has a nonzero moon key at midnight. Smoothly move it
    // from the western night horizon to the eastern one over six hours,
    // not in a single frame when the game's clock wraps to zero.
    const t=(h>=21?h-21:h+3)/6;
    azimuth=1.05-2.10*t*t*(3-2*t);
  }
  const planar=Math.cos(elevation);
  return {x:Math.sin(azimuth)*planar,y:-Math.sin(elevation),z:-Math.cos(azimuth)*planar};
}
