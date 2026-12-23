/** Cosmetic fire and smoke design. No gameplay spread, ignition or physics rules. */
export type FireDetail={slices:3|5|7;flames:number;puffs:number;brushCells:number};
const clamp=(v:number,lo=0,hi=1)=>Math.max(lo,Math.min(hi,v));
const smooth=(a:number,b:number,x:number)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
const fract=(v:number)=>v-Math.floor(v);
export function fireDetail(distance:number,low:boolean,strong=false):FireDetail{
 if(low)return {slices:3,flames:distance<10?(strong?6:3):1,puffs:distance<12?3:1,brushCells:16};
 if(distance<10)return {slices:7,flames:strong?10:4,puffs:5,brushCells:36};
 if(distance<20)return {slices:5,flames:strong?6:3,puffs:3,brushCells:25};
 return {slices:3,flames:strong?3:2,puffs:2,brushCells:16};
}
const lowCaps=[30,28,12] as const,normalCaps=[60,54,24] as const;
export function firePoolCaps(low:boolean):readonly [number,number,number]{
 return low?lowCaps:normalCaps;
}
export function fireSeed(x:number,z:number){
 return fract(Math.sin(x*77.1+z*17.53)*34133);
}
export function firePulse(time:number,seed:number){
 return .90+.13*Math.sin(time*5.7+seed*19)+.05*Math.sin(time*11.3+seed*8);
}
/** Continuous smoke train. At wrap opacity is zero at both ends, so puffs
 * never jump visibly back to the source. Advect with the same weather trend. */
export function smokePuff(time:number,seed:number,index:number,count:number,storm:number,scale:number){
 const age=fract(time*(.17+.045*seed)+index/Math.max(1,count)+seed);
 const fade=smooth(0,.15,age)*(1-smooth(.70,1,age));
 const wind=(.45+clamp(storm)*1.5);
 const heading=.65+.26*Math.sin(time*.075)+(seed-.5)*.19;
 const drift=age*age*wind*scale;
 const sway=.16*Math.sin(age*5.2+seed*17+index)*age*scale;
 return {age,opacity:fade*(.67-.19*age),x:Math.cos(heading)*drift-Math.sin(heading)*sway,
  z:Math.sin(heading)*drift+Math.cos(heading)*sway,y:(.60+age*3.1)*scale,
  width:(.64+age*1.52)*scale,height:(.78+age*1.82)*scale};
}
export function fireFlamePlacement(index:number,count:number,span:number,seed:number,time:number){
 const phase=index*2.399963+seed*6.28,spread=(.14+.52*Math.sqrt(index/Math.max(1,count-1)))*span*.36;
 return {x:Math.cos(phase)*spread,z:Math.sin(phase)*spread,
  width:(.60+.27*Math.abs(Math.sin(seed*17+index)))*firePulse(time,seed+index*.17),
  height:(.95+.37*Math.abs(Math.cos(seed*9+index*2.1)))*firePulse(time,seed+index*.23)};
}

/** Deterministic buoyant ember path. Cosmetic only: it never ignites world cells.
 * Motion and fades are continuous, with no accumulated simulation or RNG. */
export function fireEmber(time:number,seed:number,index:number,count:number,storm:number,scale:number){
 const r=fract(Math.sin(seed*791.7+index*139.31)*43173.17);
 const age=fract(time*(.54+.32*r)+index/Math.max(1,count)+seed);
 const drift=age*age*(.35+clamp(storm)*1.8)*scale;
 const phase=seed*6.28+index*2.399963;
 const swirl=.14*Math.sin(age*7+phase)*age*scale;
 const spread=(.12+r*.25)*scale*(1+age*.9);
 const rise=(.35+age*(1.9+r*.65))*scale;
 return {x:Math.cos(phase)*spread+drift*.85+swirl,z:Math.sin(phase)*spread+drift*.52,
   y:rise,alpha:smooth(0,.09,age)*(1-smooth(.53,1,age)),size:(.047+.045*r)*(1-age*.5)*Math.min(scale,1.35),
   angle:-Math.atan2(drift+.12,rise),age,color:age<.35?0xffe6a3:age<.70?0xffa43e:0xf05717};
}
