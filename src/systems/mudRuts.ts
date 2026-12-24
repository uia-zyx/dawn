import {keys as driveKeys} from "./input";
import {clearPendingTireTracks,finishPendingChunk,queuePendingTrack} from "../engine/pendingTireTracks";
import {pressTireTrace} from "../engine/tireTracks";
import {roadCutAt} from "../engine/roadCutGrid";
import {tireSupports} from "../config/suspension";
import { chunks } from "../engine/world";
import { atBuilding, terrain } from "../engine/region";
import { pressRut, rutAt, rutFootprint } from "../engine/ruts";
import {refreshWaterDepth} from "../engine/water";
import { landscape } from "../engine/landscape";
import { mudDepth, tireSoil } from "../config/offroad";
import { rutGain } from "../config/vehiclePhysics";
import { world } from "../engine/state";
import type { Car } from "../engine/types";


const changed = new Set<string>();
const soilChanged=new Set<string>();
let refreshed=0;
let lastSeed="";
function dirtyTrack(x:number,z:number,soil=true){
  for(let cx=Math.floor((x-1)/32);cx<=Math.floor((x+1)/32);cx++)for(let cz=Math.floor((z-1)/32);cz<=Math.floor((z+1)/32);cz++){
    const k=cx+","+cz;
    if(chunks.has(k)){changed.add(k);if(soil)soilChanged.add(k);}
  }
}
const pressure=new Map<string,number>();
export function workMud(car:Car,prevX:number,prevZ:number,throttle:number,dt:number) {
  if(lastSeed!==world.seed||world.elapsed<refreshed){lastSeed=world.seed;refreshed=0;changed.clear();soilChanged.clear();pressure.clear();clearPendingTireTracks();}
  const travel=Math.hypot(car.x-prevX,car.z-prevZ);
  if(!throttle&&travel<.015)return;
  const s=Math.sin(car.angle),c=Math.cos(car.angle);
  const load=car.style==="van"?1.24:car.style==="pickup"?1.10:1;
  let slot=0;
  for(const [side,axle] of tireSupports){
    if((car.wheelsLost??0)&(1<<slot++))continue;
    const x=(car.x+prevX)*.5+side*c+axle*s,z=(car.z+prevZ)*.5-side*s+axle*c;
    const t=terrain(x,z);
    if(t.edge<-.4||atBuilding({x,z},.9))continue;
    const road=t.surface==="asphalt"||t.surface==="crossing"||t.road<3.65&&!t.surface;
    const sealed=road||t.surface&&t.surface!=="park";
    const mud=tireSoil(mudDepth(t,world.groundWetness),rutAt(x,z));
    const slip=throttle ? Math.max(0,1-travel/(dt*4+.001)) : 0;
    // Keep bridge decks and buildings intact; normal pavement bears rubber
    // marks and very shallow compaction, whereas soft ground sinks visibly.
    if(!(sealed&&t.edge<1.1)&&!(t.h>9&&!sealed)){
      queuePendingTrack(prevX+side*c+axle*s,prevZ-side*s+axle*c,
        car.x+side*c+axle*s,car.z-side*s+axle*c,slot,!!sealed,mud);
      const range=Math.max(1,Math.ceil(travel/.20));
      for(let j=0;j<range;j++){
        const f=(j+.5)/range, px=prevX+(car.x-prevX)*f+side*c+axle*s,
          pz=prevZ+(car.z-prevZ)*f-side*s+axle*c;
        const stamps=pressTireTrace(px,pz,{road:!!sealed,moisture:sealed?world.groundWetness:mud,
          load,slip,distance:travel/range,dt:dt/range,broken:roadCutAt(px,pz)/.24});
        if(stamps.length)dirtyTrack(px,pz,!sealed);
        for(const e of stamps)if(Math.abs(e.x-px)>1||Math.abs(e.z-pz)>1)dirtyTrack(e.x,e.z,!sealed);
      }
    }
    if(t.road<4.2||t.h>6||sealed)continue;
    const gain=rutGain(mud,load,car.speed,slip,dt);
    if(gain<=0)continue;
    for(const footprint of rutFootprint(x,z,gain)){
      const k=footprint.x+","+footprint.z;
      const current=(pressure.get(k)??0)+footprint.pressure;
      if(current<.014){pressure.set(k,current);continue;}
      pressure.delete(k);
      const e=pressRut(footprint.x,footprint.z,current);
      if(!e)continue;
      dirtyTrack(e.x,e.z);
    }
  }
  if(pressure.size>1024)pressure.clear();
}
export function refreshRuts(){
  if(lastSeed!==world.seed||world.elapsed<refreshed){lastSeed=world.seed;refreshed=0;changed.clear();soilChanged.clear();pressure.clear();clearPendingTireTracks();}
  // No synchronous terrain/vegetation rebuild in a driving frame.
  // Actual physics and the lightweight tire strips update immediately.
  if(world.player.car&&(Math.hypot(world.player.car.vx,world.player.car.vz)>.85||driveKeys.KeyW||driveKeys.KeyS)){
    if(changed.size>15)for(const k of changed)if(!chunks.has(k)){changed.delete(k);soilChanged.delete(k);}
    return false;
  }
  if(!changed.size||world.elapsed-refreshed<.85)return false;
  refreshed=world.elapsed;
  // Terrain rebuild already updates vegetation. Do not schedule a second
  // full object+plant rebuild. One affected chunk per interval limits hitches.
  let budget=1,rebuilt=false;
  for(const k of changed){
    changed.delete(k);
    const chunk=chunks.get(k);
    const soil=soilChanged.delete(k);
    if(!chunk||chunk.visualReady===false){finishPendingChunk(k);continue;}
    landscape(chunk,true,soil);if(soil)refreshWaterDepth(chunk);finishPendingChunk(k);rebuilt=true;
    if(--budget===0)break;
  }
  return rebuilt;
}
