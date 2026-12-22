import type {Point} from "./types";
const empty:readonly never[]=[];
/** Local moving-entity bins; exact distance and line tests stay with AI.
 * Sequential moves update membership, preserving immediate neighbor checks. */
export class PointIndex<T extends Point>{
 private bins=new Map<number,Map<number,Set<T>>>();
 private locations=new WeakMap<T,readonly [number,number]>();
 constructor(private readonly size:number,entities:readonly T[]){
   for(const e of entities)this.move(e);
 }
 move(e:T){
   const x=Math.floor(e.x/this.size),z=Math.floor(e.z/this.size),old=this.locations.get(e);
   if(old&&old[0]===x&&old[1]===z)return;
   if(old){
     const row=this.bins.get(old[0]),bin=row?.get(old[1]);bin?.delete(e);
     if(bin&&!bin.size)row!.delete(old[1]);if(row&&!row.size)this.bins.delete(old[0]);
   }
   let row=this.bins.get(x);if(!row){row=new Map();this.bins.set(x,row);}
   let bin=row.get(z);if(!bin){bin=new Set();row.set(z,bin);}
   bin.add(e);this.locations.set(e,[x,z]);
 }
 *near(x:number,z:number,r:number):IterableIterator<T>{
   for(let i=Math.floor((x-r)/this.size);i<=Math.floor((x+r)/this.size);i++){
     const row=this.bins.get(i);if(!row)continue;
     for(let j=Math.floor((z-r)/this.size);j<=Math.floor((z+r)/this.size);j++)
       yield* row.get(j)??empty;
   }
 }
}
