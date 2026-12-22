import type {VoxelBatch} from "./render";
import { elevation } from "./region";
import { rutAt } from "./ruts";
import { tireTrackDepth } from "./tireTracks";
import { world } from "./state";

type Mark={x:number;z:number;endX:number;endZ:number;y0:number;y1:number;angle:number;road:boolean;wet:number;slot:number;chunk:string};
const marks:Mark[]=[];
const recent=new Map<number,Mark>();
const limit=420;
const chunkKey=(x:number,z:number)=>Math.floor(x/32)+","+Math.floor(z/32);
const support=(x:number,z:number)=>elevation(x,z)+tireTrackDepth(x,z)+rutAt(x,z)+.025;
export function clearPendingTireTracks(){marks.length=0;recent.clear();}
export function finishPendingChunk(chunk:string){
  for(let i=marks.length-1;i>=0;i--)if(marks[i].chunk===chunk)marks.splice(i,1);
  for(const [slot,m] of recent)if(m.chunk===chunk)recent.delete(slot);
}
export function queuePendingTrack(x:number,z:number,endX:number,endZ:number,slot:number,road:boolean,wet:number){
  const dx=endX-x,dz=endZ-z,length=Math.hypot(dx,dz);
  if(length<.025)return;
  const angle=Math.atan2(dx,dz),chunk=chunkKey((x+endX)*.5,(z+endZ)*.5);
  const old=recent.get(slot);
  const aligned=old&&old.chunk===chunk&&old.road===road&&Math.cos(old.angle-angle)>.992&&
    Math.hypot(x-old.endX,z-old.endZ)<.16&&Math.hypot(endX-old.x,endZ-old.z)<1.9;
  if(aligned){old.endX=endX;old.endZ=endZ;old.y1=support(endX,endZ);old.angle=Math.atan2(endX-old.x,endZ-old.z);return;}
  const mark={x,z,endX,endZ,y0:support(x,z),y1:support(endX,endZ),angle,road,wet,slot,chunk};marks.push(mark);recent.set(slot,mark);
  if(marks.length>limit){const gone=marks.shift()!;if(recent.get(gone.slot)===gone)recent.delete(gone.slot);}
}
/** Lightweight visual trace while a car is moving. Real track depth is
 * already in the collision heightfield; expensive ground remesh is queued
 * until a stop. A single shared thin-instance batch; no mesh per tire mark. */
export function drawPendingTireTracks(batch:VoxelBatch){
  const p=world.player;
  for(const m of marks){
    const x=(m.x+m.endX)*.5,z=(m.z+m.endZ)*.5;
    if(Math.abs(x-p.x)>34||Math.abs(z-p.z)>34)continue;
    const {y0,y1}=m,length=Math.hypot(m.endX-m.x,m.endZ-m.z);
    const pitch=-Math.atan2(y1-y0,Math.max(.05,length));
    const color=m.road?0x393a3b:m.wet>.45?0x594735:0x706044;
    batch.box(x,(y0+y1)*.5,z,m.road?.26:.42,.012,length+.035,color,m.angle,pitch,0,m.road?"rubber":"soil");
  }
}
