/** Time to the first grid boundary. Handles negative coordinates and a
 * direction reversal at a boundary without waiting a whole additional tile. */
export function nextBoundarySeconds(x:number,z:number,vx:number,vz:number,size=32){
  function time(p:number,v:number){
    if(Math.abs(v)<.25)return Infinity;
    const c=Math.floor(p/size);
    return Math.max(0,((v>0?c+1:c)*size-p)/v);
  }
  return Math.min(time(x,vx),time(z,vz));
}

/** Look ahead for walkers as well as cars. Process each crossed edge even
 * at corners, since a diagonal trajectory may visit an intermediate cell. */
export function approachingChunks(x:number,z:number,vx:number,vz:number,size=32){
  const speed=Math.hypot(vx,vz);
  if(speed<.5)return [];
  // Fast diagonal travel may cover more than one tile width along its path
  // while crossing only one boundary per axis. Cap the predicted cell, not
  // length, so fast diagonal motion gets the whole 2.5s preparation window
  // without requesting any second ring or exceeding the same six extras.
  const horizon=Math.max(21,speed*2.5)/speed;
  const cx=Math.floor(x/size),cz=Math.floor(z/size);
  const nx=Math.max(cx-1,Math.min(cx+1,Math.floor((x+vx*horizon)/size)));
  const nz=Math.max(cz-1,Math.min(cz+1,Math.floor((z+vz*horizon)/size)));
  if(nx===cx&&nz===cz)return [];
  const result:{x:number;z:number}[]=[];
  const edges:{t:number;x:number;z:number}[]=[];
  if(nx!==cx)edges.push({t:((vx>0?cx+1:cx)*size-x)/vx,x:nx-cx,z:0});
  if(nz!==cz)edges.push({t:((vz>0?cz+1:cz)*size-z)/vz,x:0,z:nz-cz});
  edges.sort((a,b)=>a.t-b.t);
  let i=cx,j=cz;
  for(const edge of edges){
    i+=edge.x;j+=edge.z;
    const ring:{x:number;z:number}[]=[];
    for(let a=i-1;a<=i+1;a++)for(let b=j-1;b<=j+1;b++)
      if((Math.abs(a-cx)>1||Math.abs(b-cz)>1)&&!result.some(p=>p.x===a&&p.z===b))ring.push({x:a,z:b});
    ring.sort((a,b)=>Math.hypot((a.x+.5)*size-x,(a.z+.5)*size-z)-Math.hypot((b.x+.5)*size-x,(b.z+.5)*size-z));
    result.push(...ring);
  }
  return result;
}

/** Never starve optional streaming during consistently slow render frames.
 * A single stage per display frame; urgent deadlines override cooldown. */
export function streamWorkDue(fast:boolean,since:number,seconds:number){
  return since<0||seconds<.7||since+1e-6>=(fast?.075:.2);
}

/** The collision ring is mandatory. A chunk outside it can survive an edge
 * if it belongs to the currently predicted next ring (at most six extras).
 * A hard jump passes an empty look-ahead; ordinary stationary frames do not
 * manufacture any new look-ahead. */
export function keepStreamChunk(x:number,z:number,cx:number,cz:number,
  approaching:readonly {x:number;z:number}[]){
  return Math.abs(x-cx)<=1&&Math.abs(z-cz)<=1||approaching.some(p=>p.x===x&&p.z===z);
}
