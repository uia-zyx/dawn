import type {FootSurface} from "./audioDesign";
import pavement from "./footstepBank/pavement";
import floor from "./footstepBank/floor";
import grass from "./footstepBank/grass";
import earth from "./footstepBank/earth";
import gravel from "./footstepBank/gravel";
import mud from "./footstepBank/mud";
import snow from "./footstepBank/snow";
import water from "./footstepBank/water";
const bank:Record<FootSurface,string[]>={pavement,floor,grass,earth,gravel,mud,snow,water};
/** Decode only the selected pre-baked PCM. Never synthesize waveforms on
 * the animation frame; Web Audio buffers stay in a bounded runtime cache. */
export function bakedFootstep(surface:FootSurface,index:number){
 const samples=bank[surface],data=atob(samples[(index>>>0)%samples.length]);
 const out=new Float32Array(data.length/2);
 for(let i=0;i<out.length;i++){
   const unsigned=data.charCodeAt(2*i)|(data.charCodeAt(2*i+1)<<8);
   out[i]=(unsigned>=32768?unsigned-65536:unsigned)/32767;
 }
 return out;
}
