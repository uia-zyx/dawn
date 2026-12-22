import type {ResolvedQuality} from "./graphicsPresets";
/** Film-stock grain, in 8-bit variance units rather than a global tint.
 * Fine monochrome stock: keep the effect restrained so world detail and signs remain readable. */
export function filmGrainIntensity(quality:ResolvedQuality,film:boolean){
  return film?(quality==="low"?3:6):quality==="low"?2:quality==="medium"?3.5:4.5;
}
export function parseFilmGrain(value:string|null|undefined){return value!=="false";}
