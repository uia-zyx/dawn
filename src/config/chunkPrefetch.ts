/** Preload only the approaching edge of the next 3×3 window. A vehicle
 * traveling along a straight road no longer generates 3 chunks on the same
 * frame as the boundary crossing. At most one extra is built per call. */
export function approachingChunks(x:number,z:number,vx:number,vz:number,size=32){
  const speed=Math.hypot(vx,vz);
  if(speed<3)return [];
  const horizon=Math.min(size-.1,Math.max(14,speed*1.35));
  const cx=Math.floor(x/size),cz=Math.floor(z/size);
  const nx=Math.floor((x+vx/speed*horizon)/size),nz=Math.floor((z+vz/speed*horizon)/size);
  if(nx===cx&&nz===cz)return [];
  const result:{x:number;z:number}[]=[];
  for(let i=nx-1;i<=nx+1;i++)for(let j=nz-1;j<=nz+1;j++)
    if(Math.abs(i-cx)>1||Math.abs(j-cz)>1)result.push({x:i,z:j});
  return result.sort((a,b)=>
    Math.hypot((a.x+.5)*size-x,(a.z+.5)*size-z)-
    Math.hypot((b.x+.5)*size-x,(b.z+.5)*size-z));
}
