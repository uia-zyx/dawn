import {brushLife,brushRadius,type BrushCell} from "./brushSpread";
import type {Point} from "../engine/types";
type LocalFire=Point&{until:number;start?:number;cells?:readonly BrushCell[]};
const range=18,range2=range*range;
const d2=(a:Point,b:Point)=>(a.x-b.x)**2+(a.z-b.z)**2;
/** Cosmetic source selection follows the already-active game field. The
 * original ignition position is not the current visible fire front. */
export function nearestFireLight(f:LocalFire,p:Point,now:number):Point|undefined{
  if(f.until<=now||(f.start!==undefined&&f.start>now))return;
  if(!f.cells?.length)return d2(f,p)<range2?f:undefined;
  // The actual field is bounded to brushRadius along each world axis.
  // Reject distant fields in O(1); at most brushLimit live cells are scanned
  // once, using squared distances and a running minimum, with no sort.
  const dx=Math.max(0,Math.abs(f.x-p.x)-brushRadius),dz=Math.max(0,Math.abs(f.z-p.z)-brushRadius);
  if(dx*dx+dz*dz>=range2)return;
  let best:BrushCell|undefined,bestDistance=range2;
  for(const c of f.cells){
    if(now-c.born>=brushLife)continue;
    const distance=d2(c,p);
    if(distance<bestDistance){bestDistance=distance;best=c;}
  }
  return best;
}
