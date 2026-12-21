import type { Point } from "./types";
import { atBuilding, terrain, townDistrictAt } from "./region";

export const canPlaceTrailCamp = (p:Point) => {
  const d=townDistrictAt(p.x,p.z);
  if(d&&Math.max(Math.abs(d.hub.x-p.x),Math.abs(d.hub.z-p.z))<d.extent+38)return false;
  if(atBuilding(p,15))return false;
  let min=Infinity,max=-Infinity;
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
    const t=terrain(p.x+i*4.4,p.z+j*4.4);
    if(t.edge<4||t.road<5||t.h>6||t.wet)return false;
    min=Math.min(min,t.h);max=Math.max(max,t.h);
  }
  return max-min<1.6;
};
