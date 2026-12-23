import {terrainRegionContext} from "./region";
import {samplesMatchRegion,type TerrainSamples} from "./terrainSampling";
export type TerrainRequest={epoch:number;key:string;cx:number;cz:number;context:ReturnType<typeof terrainRegionContext>};
export type TerrainResponse={epoch:number;key:string;samples?:TerrainSamples};
let create:(()=>Worker)|undefined,worker:Worker|undefined,epoch=0,previousContext:ReturnType<typeof terrainRegionContext>|undefined;
const pending=new Map<string,number>(),cache=new Map<string,TerrainSamples>();
let requested=0,consumed=0,rejected=0;
export const terrainWorkerStats=()=>({requested,consumed,rejected,pending:pending.size,ready:cache.size});
function publish(){const canvas=typeof document!=="undefined"?document.getElementById("game"):null;if(canvas){canvas.dataset.terrainWorker=JSON.stringify(terrainWorkerStats());}}
export function attachTerrainWorker(factory:()=>Worker){create=factory;publish();}
export function clearTerrainPrefetch(){epoch++;previousContext=undefined;pending.clear();cache.clear();worker?.terminate();worker=undefined;requested=consumed=rejected=0;if(create)publish();}
function context(){
  const value=terrainRegionContext();
  if(!previousContext||value.seed!==previousContext.seed||value.basin!==previousContext.basin||value.active!==previousContext.active){epoch++;pending.clear();cache.clear();worker?.terminate();worker=undefined;previousContext=value;}
  return value;
}
export function requestTerrain(cx:number,cz:number){
  if(!create)return;
  const ctx=context(),key=cx+","+cz;
  if(cache.has(key)||pending.has(key)||pending.size>=3)return;
  try{
    if(!worker){
      worker=create();
      worker.onmessage=(event:MessageEvent<TerrainResponse>)=>{
        const r=event.data;if(r.epoch!==epoch)return;
        pending.delete(r.key);
        if(!r.samples)return;
        while(cache.size>=8)cache.delete(cache.keys().next().value!);
        cache.set(r.key,r.samples);publish();
      };
      worker.onerror=()=>{worker?.terminate();worker=undefined;pending.clear();create=undefined;};
    }
    pending.set(key,performance.now());requested++;publish();
    worker.postMessage({epoch,key,cx,cz,context:ctx} satisfies TerrainRequest);
  }catch{pending.delete(key);create=undefined;}
}
export function takeTerrain(cx:number,cz:number){
  if(!create)return undefined;
  context();const key=cx+","+cz,entry=cache.get(key);
  if(!entry)return undefined;
  cache.delete(key);
  if(!samplesMatchRegion(cx,cz,entry)){rejected++;publish();return undefined;}
  consumed++;publish();return entry;
}

/** Pending samples should get a short head start, but the main thread must
 * fall back when a worker is unavailable or takes too long. */
export function terrainAvailability(cx:number,cz:number){
  if(!create)return "unsupported";
  context();
  const key=cx+","+cz;
  if(cache.has(key))return "ready";
  const started=pending.get(key);
  return started!==undefined&&performance.now()-started<180?"pending":"unsupported";
}
