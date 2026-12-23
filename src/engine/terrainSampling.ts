import { terrain } from "./region";
export type TerrainSample=ReturnType<typeof terrain>;
export interface TerrainSamples{corners:TerrainSample[];centers:TerrainSample[];}
/** Shared deterministic sampler. Collision still owns mutable heights on the main thread. */
export function sampleStaticTerrain(cx:number,cz:number):TerrainSamples{
  const corners:TerrainSample[]=[],centers:TerrainSample[]=[];
  for(let i=0;i<=32;i++)for(let j=0;j<=32;j++)corners.push(terrain(cx*32+i,cz*32+j));
  for(let i=0;i<32;i++)for(let j=0;j<32;j++)centers.push(terrain(cx*32+i+.5,cz*32+j+.5));
  return {corners,centers};
}
export function sameTerrain(a:TerrainSample,b:TerrainSample){
  return (Object.keys(a) as (keyof TerrainSample)[]).every(k=>Object.is(a[k],b[k]));
}
/** Spot-check region generation after streaming and reject a stale snapshot. */
export function samplesMatchRegion(cx:number,cz:number,data:TerrainSamples){
  if(data.corners.length!==1089||data.centers.length!==1024)return false;
  for(const [i,j] of [[0,0],[0,32],[32,0],[32,32],[16,16]]){
    const sample=data.corners[i*33+j];if(!sample||!sameTerrain(sample,terrain(cx*32+i,cz*32+j)))return false;
  }
  for(const [i,j] of [[0,0],[31,31],[15,15]]){
    const sample=data.centers[i*32+j];if(!sample||!sameTerrain(sample,terrain(cx*32+i+.5,cz*32+j+.5)))return false;
  }
  return true;
}
