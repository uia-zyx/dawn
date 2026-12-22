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

export const brushExtent=960;
export const brushRun=66;
export const brushRadius=34;
export type BrushField={cells:BrushCell[];started:number;burned:number;nextSpread:number};
export function stepBrush(origin:Point,f:BrushField,available:(x:number,z:number)=>boolean,
  now:number,weatherFront:number,wetness:number) {
  if(now<f.nextSpread)return [];
  f.nextSpread=now+brushInterval;
  // Only current flames are simulated; stable scars live in the terrain ledger.
  f.cells=f.cells.filter(c=>now-c.born<=brushLife);
  if(now-f.started>=brushRun||f.burned>=brushExtent||brushSoaked(weatherFront,wetness))return [];
  const near=(x:number,z:number)=>
    Math.abs(x-origin.x)<=brushRadius&&Math.abs(z-origin.z)<=brushRadius&&available(x,z);
  const added=frontier(f.cells,near,now).slice(0,brushExtent-f.burned);
  f.burned+=added.length; f.cells.push(...added);
  return added;
}
/** Rules for game weather IDs and ground-wetness only. */
export function brushSoaked(front:number,wetness:number){
  return front===1||front===4||wetness>.66;
}
