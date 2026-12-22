import {groundTriangle} from "./groundProfile";
export const trackResolution=4;
const limit=70000;
export type TireTrace=[depth:number,wear:number,road:0|1];
const nodes=new Map<string,TireTrace>();
const cellRefs=new Map<number,Map<number,number>>();
type SavedTrace=readonly [string,number,number,0|1];
const cachedRecords=new Map<string,SavedTrace>();
const key=(x:number,z:number)=>x+","+z;
const zero:TireTrace=[0,0,0];
const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));
function cellReferences(qx:number,qz:number,delta:number){
  const x=qx/4,z=qz/4;
  for(let i=Math.ceil(x-1);i<=Math.floor(x);i++)for(let j=Math.ceil(z-1);j<=Math.floor(z);j++){
    let row=cellRefs.get(i);
    if(!row){if(delta<0)continue;row=new Map();cellRefs.set(i,row);}
    const n=(row.get(j)??0)+delta;
    if(n>0)row.set(j,n);else row.delete(j);
    if(!row.size)cellRefs.delete(i);
  }
}
function set(qx:number,qz:number,trace:TireTrace){
  const k=key(qx,qz);
  if(!nodes.has(k))cellReferences(qx,qz,1);
  nodes.set(k,trace);
  cachedRecords.set(k,[k,Math.round(trace[0]*100000)/100000,Math.round(trace[1]*1000)/1000,trace[2]]);
}
export function clearTireTracks(){nodes.clear();cellRefs.clear();cachedRecords.clear();}
export function tireTrackRecords(){return Array.from(cachedRecords.values());}
export function restoreTireTracks(records:readonly (readonly [string,number,number,0|1])[]){
  clearTireTracks();
  for(const [k,d,w,r] of records){const [x,z]=k.split(",").map(Number);set(x,z,[d,w,r]);}
}
export const tireTrackCell=(x:number,z:number)=>cellRefs.get(x)?.has(z)??false;
export function tireTrackAt(x:number,z:number):TireTrace {
  if(!nodes.size||!tireTrackCell(Math.floor(x),Math.floor(z)))return zero;
  const px=x*4,pz=z*4,i=Math.floor(px),j=Math.floor(pz),u=px-i,v=pz-j;
  const a=nodes.get(key(i,j))??zero,b=nodes.get(key(i+1,j))??zero,c=nodes.get(key(i,j+1))??zero,d=nodes.get(key(i+1,j+1))??zero;
  const mix=(k:0|1|2)=>groundTriangle(a[k],b[k],c[k],d[k],u,v);
  return [mix(0),mix(1),mix(2)>.25?1:0];
}
export const tireTrackDepth=(x:number,z:number)=>tireTrackAt(x,z)[0];
export type TrackLoad={road:boolean;moisture:number;load:number;slip:number;distance:number;dt:number;broken:number};
/** Pressure under moving tires. Asphalt mostly takes a rubber mark; badly
 * weathered pavement deforms slowly. Wet soil compacts much faster. */
export function trackPressure(input:TrackLoad){
  const wet=clamp(input.moisture,0,1),slip=clamp(input.slip,0,1),broken=clamp(input.broken,0,1);
  const passage=Math.max(0,input.distance)+slip*Math.max(0,input.dt)*.34;
  const load=clamp(input.load,.3,2);
  return {
    depth:passage*load*(input.road?(.002+broken*.012+wet*.0015)*(.8+slip*.7):
      (.028+wet*.090)*(.8+slip*.8)),
    wear:passage*load*(input.road?.80:.92)*(1+slip*.62),
    cap:input.road?.043:.19,
  };
}
// All positions are in world metres. Return touched one-metre cells so the
// caller only refreshes nearby intersecting chunks, including their seams.
export function pressTireTrace(x:number,z:number,input:TrackLoad):Array<{x:number;z:number}>{
  const pressure=trackPressure(input);
  if(pressure.wear<.00001)return [];
  const radius=.34,changed:Array<{x:number;z:number}>=[];
  for(let qx=Math.ceil((x-radius)*4);qx<=Math.floor((x+radius)*4);qx++)
    for(let qz=Math.ceil((z-radius)*4);qz<=Math.floor((z+radius)*4);qz++){
      const n=Math.hypot(qx/4-x,qz/4-z)/radius;
      if(n>=1)continue;
      const weight=(1-n*n)*.85,old=nodes.get(key(qx,qz))??zero;
      const depth=Math.min(pressure.cap,old[0]+pressure.depth*weight*(1-old[0]/pressure.cap*.70));
      const wear=clamp(old[1]+pressure.wear*weight*(1-old[1]*.70),0,1);
      const road=input.road?1:0;
      if(depth===old[0]&&wear===old[1])continue;
      set(qx,qz,[depth,wear,road]);
      changed.push({x:qx/4,z:qz/4});
    }
  while(nodes.size>limit){
    const oldKey=nodes.keys().next().value!;
    nodes.delete(oldKey);cachedRecords.delete(oldKey);const [x,z]=oldKey.split(",").map(Number);
    cellReferences(x,z,-1);
    changed.push({x:x/4,z:z/4});
  }
  return changed;
}
