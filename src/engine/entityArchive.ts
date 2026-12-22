import type {Point} from "./types";
const cell=64;
function key(x:number,z:number){return x+","+z;}

/** Persisted entities are parked by world cell; a local query never scans the full map. */
export class EntityArchive<T extends Point> {
  private buckets=new Map<string,T[]>();
  private count=0;
  private changed=new Set<string>();
  archive(value:T) {
    const k=key(Math.floor(value.x/cell),Math.floor(value.z/cell));
    const list=this.buckets.get(k);
    if(list)list.push(value);else this.buckets.set(k,[value]);
    this.changed.add(k);
    this.count++;
  }
  clear(){
    for(const k of this.buckets.keys())this.changed.add(k);
    this.buckets.clear();this.count=0;
  }
  takeNear(p:Point,r:number,disk=false,accept:(value:T)=>boolean=()=>true):T[] {
    const found:T[]=[];
    for(let x=Math.floor((p.x-r)/cell);x<=Math.floor((p.x+r)/cell);x++)
      for(let z=Math.floor((p.z-r)/cell);z<=Math.floor((p.z+r)/cell);z++){
        const k=key(x,z),group=this.buckets.get(k);
        if(!group)continue;
        const outside:T[]=[];
        for(const v of group){
          if((disk?Math.hypot(p.x-v.x,p.z-v.z)<=r:Math.abs(p.x-v.x)<=r&&Math.abs(p.z-v.z)<=r)&&accept(v))found.push(v);
          else outside.push(v);
        }
        if(outside.length!==group.length){
          this.changed.add(k);
          if(outside.length)this.buckets.set(k,outside);else this.buckets.delete(k);
        }
      }
    this.count-=found.length;
    return found;
  }
  touch(v:T){const k=key(Math.floor(v.x/cell),Math.floor(v.z/cell));if(this.buckets.has(k))this.changed.add(k);}
  *values(){for(const group of this.buckets.values())yield* group;}
  get size(){return this.count;}
  get cells(){return this.buckets.size;}
  dirty(){return [...this.changed];}
  /** Empty values serve as tombstones and are written atomically with the core snapshot. */
  cell(k:string):readonly T[]{return this.buckets.get(k)??[];}
  markClean(){this.changed.clear();}
  retry(keys:readonly string[]){for(const k of keys)this.changed.add(k);}
}
