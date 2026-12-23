import {valleyLight} from "./valleyLight";
const clamp=(v:number)=>Math.max(0, Math.min(1,v));
/** Neutral midtones, warmer sunlight and cool shade. Weather changes the
 * film's grade gradually; preserve colour identity of vehicles and clothes. */
export function cinematicGrade(hour:number,weather:number){
  const cloud=clamp(weather),{warmth,dark,sun}=valleyLight(hour,cloud);
  const clear=1-cloud;
  return {
    shadowHue:Math.round(211+dark*9-cloud*8),
    shadowDensity:Math.round(7+clear*9+dark*5),
    highlightHue:Math.round(48-warmth*15+cloud*16),
    highlightDensity:Math.round(4+warmth*25+clear*5*sun),
    saturation:Math.round(8+clear*7+warmth*4-dark*5-cloud*7),
    // A soft contrast curve under overcast, more separation in clear sunlight.
    contrast:1.042+clear*.108+warmth*.035-dark*.045,
    exposureAdjustment:1+cloud*.045+dark*.035,
  };
}
