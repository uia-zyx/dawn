import type { Point } from "../engine/types";
/** Abstract game tile update rules, deliberately bounded to the streamed play area. */
export type BrushCell = Point & { born:number };
export const brushLimit=240;
export const brushBatch=18;
export const brushLife=4;
export const brushInterval=.72;
export const tileKey=(x:number,z:number)=>Math.floor(x)+","+Math.floor(z);
export function frontier(cells:readonly BrushCell[],available:(x:number,z:number)=>boolean,now:number) {
  const seen=new Set(cells.map(p=>tileKey(p.x,p.z)));
  const out:BrushCell[]=[];
  if(cells.length>=brushLimit)return out;
  // Breadth-first expansion over connected game tiles. Diagonal corners
  // cannot jump a strip of road or water. Every accepted tile is unique.
  for(const p of cells){
    if(now-p.born>brushLife||now-p.born<brushInterval*.92)continue;
    for(const [dx,dz] of [[1,0],[0,1],[-1,0],[0,-1]]){
      const x=p.x+dx,z=p.z+dz,k=tileKey(x,z);
      if(seen.has(k)||!available(x,z))continue;
      seen.add(k);out.push({x,z,born:now});
      if(out.length>=brushBatch||cells.length+out.length>=brushLimit)return out;
    }
  }
  return out;
}
