import type {ResolvedQuality} from "./graphicsPresets";
/** Film-stock grain, in 8-bit variance units rather than a global tint.
 * Fine monochrome stock: keep the effect restrained so world detail and signs remain readable. */
export function filmGrainIntensity(quality:ResolvedQuality,film:boolean){
  return film?(quality==="low"?2:3.5):quality==="low"?.65:quality==="medium"?1:1.35;
}
export function parseFilmGrain(value:string|null|undefined){return value!=="false";}
