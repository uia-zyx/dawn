/** A removed chunk's inner corners have no other owners. Only the eight
 * neighboring chunks can retain edge/corner samples, so query ownership once
 * instead of constructing a pair of owner lists for every lattice point. */
export function dropUnownedCorners(cx:number,cz:number,size:number,
  has:(x:number,z:number)=>boolean,drop:(x:number,z:number)=>void,
){
  const west=has(cx-1,cz),east=has(cx+1,cz),north=has(cx,cz-1),south=has(cx,cz+1);
  const x0=cx*size,z0=cz*size;
  for(let i=1;i<size;i++)for(let j=1;j<size;j++)drop(x0+i,z0+j);
  for(let i=1;i<size;i++){
    if(!north)drop(x0+i,z0);
    if(!south)drop(x0+i,z0+size);
    if(!west)drop(x0,z0+i);
    if(!east)drop(x0+size,z0+i);
  }
  if(!west&&!north&&!has(cx-1,cz-1))drop(x0,z0);
  if(!west&&!south&&!has(cx-1,cz+1))drop(x0,z0+size);
  if(!east&&!north&&!has(cx+1,cz-1))drop(x0+size,z0);
  if(!east&&!south&&!has(cx+1,cz+1))drop(x0+size,z0+size);
}
