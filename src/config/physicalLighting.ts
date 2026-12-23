import {valleyLight} from "./valleyLight";
const clamp=(x:number)=>Math.max(0,Math.min(1,x));
/** Renderer-calibrated relative irradiance. GLTF point/spot lights use
 * inverse-square attenuation with a smooth cutoff, unlike old range-linear lights. */
export function localLightPower(kind:"fire"|"street"|"flash"|"headlight"|"flashlight", strength=1){
  return ({fire:29,street:110,flash:42,headlight:155,flashlight:106})[kind]*Math.max(0,strength);
}
export function outdoorEnergy(hour:number,cloud:number,transmission:number){
  const c=clamp(cloud),{sun,warmth,dark}=valleyLight(hour,c);
  const horizon=Math.max(0,Math.sin((hour-6)*Math.PI/12));
  const sunVisibility=clamp(sun*7+warmth*.81);
  const daylight=1-dark;
  // Direct irradiance is reduced under dense cloud; the sky's diffuse
  // component then dominates. Retain a modest cool moon key after sunset.
  const key=(2.62+warmth*1.74)*sunVisibility*(.24+.76*clamp(transmission))*(1-c*.74)
    +(.10+.11*horizon)*daylight + dark*.17;
  const bounce=.26+.17*c+.095*warmth;
  const environment=(.91+.26*c+.10*warmth)*daylight+dark*.48;
  return {key,fill:bounce*daylight+dark*.115,environment,exposure:1.075+dark*.16+warmth*.075+c*.10};
}
