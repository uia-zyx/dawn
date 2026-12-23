/** Immutable per-chunk broad phase. Exact collision and door hinge tests
 * remain in collision.ts; this only removes impossible candidates.
 * Lists preserve object insertion order so overlapping props still resolve
 * as before. A damaged/removed object invalidates the cached chunk list. */
export type BoundsProp={x:number;z:number;w:number;d:number;type:string};
const size=4,pad=1.5;
type Index<T>={source:readonly T[];count:number;bins:Map<string,T[]>};
const cache=new WeakMap<object,Index<BoundsProp>>();
const key=(x:number,z:number)=>Math.floor(x/size)+","+Math.floor(z/size);
export function createObstacleBins<T extends BoundsProp>(objects:readonly T[]){
  const bins=new Map<string,T[]>();
  for(const o of objects){
    // A rotating door can extend beyond its closed bounding rectangle.
    const door=o.type==="door"?Math.max(o.w,o.d)*1.5:0;
    const rx=Math.max(o.w*.5,door)+pad,rz=Math.max(o.d*.5,door)+pad;
    for(let i=Math.floor((o.x-rx)/size);i<=Math.floor((o.x+rx)/size);i++)
      for(let j=Math.floor((o.z-rz)/size);j<=Math.floor((o.z+rz)/size);j++){
        const k=i+","+j,list=bins.get(k);
        if(list)list.push(o);else bins.set(k,[o]);
      }
  }
  return bins;
}
const empty:readonly never[]=[];
function indexFor<T extends BoundsProp>(owner:object,objects:readonly T[]):Index<T>{
  let index=cache.get(owner) as Index<T>|undefined;
  if(!index||index.source!==objects||index.count!==objects.length){
    index={source:objects,count:objects.length,bins:createObstacleBins(objects)};
    cache.set(owner,index);
  }
  return index;
}
export function collisionCandidates<T extends BoundsProp>(owner:object,objects:readonly T[],x:number,z:number,radius:number):readonly T[]{
  if(radius>pad||radius<0||!Number.isFinite(radius))return objects;
  return indexFor(owner,objects).bins.get(key(x,z))??empty;
}
export function collisionBoundsCandidates<T extends BoundsProp>(owner:object,objects:readonly T[],
  minX:number,minZ:number,maxX:number,maxZ:number):readonly T[]{
  const index=indexFor(owner,objects),out=new Set<T>();
  for(let i=Math.floor(minX/size);i<=Math.floor(maxX/size);i++)
    for(let j=Math.floor(minZ/size);j<=Math.floor(maxZ/size);j++)
      for(const o of index.bins.get(i+","+j)??empty)out.add(o);
  return [...out];
}
export function invalidateObstacleIndex(owner:object){cache.delete(owner);}
