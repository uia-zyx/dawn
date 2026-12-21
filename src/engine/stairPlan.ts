import type { Point } from "./types";
export function stairLane(lower:number){return lower%2?-2.8:-1.25;}
export function stepZ(lower:number,progress:number){return (lower%2?1-progress:progress)*4;}
export function stairApproach(site:Point,floor:number,targetFloor:number){
  const direction=targetFloor>floor?1:-1, lower=direction>0?floor:floor-1;
  const start=direction>0?0:1, z=stepZ(lower,start);
  return {lower,direction,start,x:site.x+stairLane(lower),z:site.z+z+(z===0?-.44:.44)};
}
export function inFloorOpening(site:Point,floor:number,p:Point){
  return floor>1&&Math.abs(p.x-site.x-stairLane(floor-1))<.72&&p.z-site.z>.22&&p.z-site.z<3.78;
}
