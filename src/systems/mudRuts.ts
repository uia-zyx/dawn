import { chunks } from "../engine/world";
import { atBuilding, terrain } from "../engine/region";
import { pressRut, rutAt } from "../engine/ruts";
import { landscape } from "../engine/landscape";
import { mudDepth } from "../config/offroad";
import { rutGain } from "../config/vehiclePhysics";
import { world } from "../engine/state";
import type { Car } from "../engine/types";
import { sky } from "./weather";

const changed = new Set<string>();
let refreshed=0;
const pressure=new Map<string,number>();
export function workMud(car:Car,prevX:number,prevZ:number,throttle:number,dt:number) {
  const travel=Math.hypot(car.x-prevX,car.z-prevZ);
  if(!throttle&&travel<.015)return;
  const s=Math.sin(car.angle),c=Math.cos(car.angle);
  const load=car.style==="van"?1.24:car.style==="pickup"?1.10:1;
  for(const side of [-.88,.88])for(const axle of [-1.25,1.25]){
    const x=(car.x+prevX)*.5+side*c+axle*s,z=(car.z+prevZ)*.5-side*s+axle*c;
    const t=terrain(x,z);
    if(t.edge<-.4||t.road<4.2||t.h>6||atBuilding({x,z},.9))continue;
    const mud=Math.min(1,mudDepth(t,sky.rain)+rutAt(x,z)*1.3);
    const slip=throttle ? Math.max(0,1-travel/(dt*4+.001)) : 0;
    const gain=rutGain(mud,load,car.speed,slip,dt);
    if(gain<=0)continue;
    const k=Math.round(x)+","+Math.round(z);
    const current=(pressure.get(k)??0)+gain;
    if(current<.014){pressure.set(k,current);continue;}
    pressure.delete(k);
    const e=pressRut(x,z,current);
    if(!e)continue;
    for(const dx of [-1,0,1])for(const dz of [-1,0,1]){
      const cell=Math.floor((e.x+dx)/32)+","+Math.floor((e.z+dz)/32);
      if(chunks.has(cell))changed.add(cell);
    }
  }
  if(pressure.size>1024)pressure.clear();
}
export function refreshRuts(){
  if(!changed.size||world.elapsed-refreshed<.32)return;
  refreshed=world.elapsed;
  // At most two height meshes per update, even while crossing a seam.
  let budget=2;
  for(const k of changed){
    changed.delete(k);
    const chunk=chunks.get(k);
    if(!chunk)continue;
    landscape(chunk);
    chunk.dirty=true;
    if(--budget===0)break;
  }
}
