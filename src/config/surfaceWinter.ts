const smooth=(t:number)=>{
  const x=Math.max(0,Math.min(1,t));
  return x*x*(3-2*x);
};
/** Dry alpine snowpack and weaker cold-weather accumulation near the local
 * snowline. Explicit mountain gating prevents winter staining lowland rocks. */
export function winterSurface(height:number,snowline:number,mountain:boolean):[number,number]{
  if(!mountain||!Number.isFinite(snowline)) return [0,0];
  return [smooth((height-snowline+2)/6),smooth((height-snowline+12)/12)];
}
