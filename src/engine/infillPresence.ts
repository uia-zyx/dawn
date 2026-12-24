import {atBuilding,campClearing} from "./region";
import type {Infill} from "./urbanInfill";

// Rendered, collidable and graded infill must use the same physical plot
// eligibility. The cached legacy-overlap result is tied to the plot identity;
// camp exclusion remains dynamic as the campaign changes phase.
const infillModelClear=new WeakMap<Infill,boolean>();
export function presentInfill(p:Infill){
  let clear=infillModelClear.get(p);
  if(clear===undefined){
    clear=[-p.w*.49,0,p.w*.49].every(dx=>[-p.d*.49,0,p.d*.49].every(dz=>!atBuilding({x:p.x+dx,z:p.z+dz},.95)));
    infillModelClear.set(p,clear);
  }
  return clear&&!campClearing(p.x,p.z);
}
