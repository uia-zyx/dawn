/** Deterministic metre-scale terrain detail, independent of render quality.
 * Every ground vertex (including chunk boundaries) uses this world-space
 * function. The existing collision triangle therefore sees the same relief. */
type NaturalGround={h:number;edge:number;road:number;street?:number;wet?:boolean;forest?:number;patch?:number;surface?:string;campPath?:boolean};
const sat=(v:number)=>Math.max(0,Math.min(1,v));
const smooth=(a:number,b:number,x:number)=>{const u=sat((x-a)/(b-a));return u*u*(3-2*u);};
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
function unit(seed:number,x:number,z:number,lane:number){
  let a=Math.imul(x^seed,0x45d9f3b)^Math.imul(z+lane*97,0x27d4eb2d);
  a=Math.imul(a^(a>>>16),0x45d9f3b);a=Math.imul(a^(a>>>16),0x119de1f3);
  return ((a^(a>>>16))>>>0)/4294967295;
}
export function reliefNoise(seed:number,x:number,z:number,scale:number,lane:number){
  const u=x/scale,v=z/scale,i=Math.floor(u),j=Math.floor(v),a=smooth(0,1,u-i),b=smooth(0,1,v-j);
  return mix(mix(unit(seed,i,j,lane),unit(seed,i+1,j,lane),a),mix(unit(seed,i,j+1,lane),unit(seed,i+1,j+1,lane),a),b);
}
export function naturalGroundRelief(seed:number,x:number,z:number,t:NaturalGround,gap:number,camp:number,strip=false){
  if(strip||t.campPath||t.edge<=.25||t.road<=4.2||gap<=4||camp>=.93||t.surface&&t.surface!=="park")return 0;
  // Shoreline, wheel-bearing roads, building foundations and authored camp
  // stay level. Fade smoothly instead of introducing a bump at the boundary.
  const blend=smooth(.3,2.4,t.edge)*smooth(4.2,9,t.road)*smooth(4,10,gap)*(1-smooth(.2,.93,camp));
  const wet=t.wet?.65:1,alpine=t.h>45?.70:1;
  const broad=reliefNoise(seed,x,z,5.4,11);
  const hummock=reliefNoise(seed,x,z,2.4,19);
  const granular=reliefNoise(seed,x,z,1.35,27);
  // Small uneven depressions across the existing collision lattice, not a
  // separate floating mesh. Their edges blend into the same actual ground.
  const hollows=reliefNoise(seed,x+1.6,z-2.1,2.1,53);
  const cup=smooth(.52,.92,hollows);
  const bump=(broad-.5)*.57+(hummock-.5)*.42+(granular-.5)*.20-cup*.085;
  return bump*blend*wet*alpine;
}
