import {generate,expandAround,setCampBasin,pruneRegion} from "./region";
import {sampleStaticTerrain} from "./terrainSampling";
import type {TerrainRequest,TerrainResponse} from "./terrainPrefetch";
let epoch=-1;
self.onmessage=(event:MessageEvent<TerrainRequest>)=>{
  const r=event.data;
  try{
    if(epoch!==r.epoch){generate(r.context.seed);setCampBasin(r.context.basin,r.context.active);epoch=r.epoch;}
    const center={x:r.cx*32+16,z:r.cz*32+16};expandAround(center);pruneRegion(center);
    self.postMessage({epoch:r.epoch,key:r.key,samples:sampleStaticTerrain(r.cx,r.cz)} satisfies TerrainResponse);
  }catch{self.postMessage({epoch:r.epoch,key:r.key} satisfies TerrainResponse);}
};
