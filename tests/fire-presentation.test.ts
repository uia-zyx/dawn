import {expect,test} from "vitest";
import {fireDetail,firePoolCaps,fireSeed,firePulse,smokePuff,fireFlamePlacement,fireEmber} from "../src/config/firePresentation";
test("smoke puffs expand, advect and fade continuously across the lifetime seam",()=>{
 const seed=.31,rate=.17+.045*seed,count=5,index=2;
 const seam=(1-index/count-seed)/rate;
 const before=smokePuff(seam-.00001,seed,index,count,.5,1);
 const after=smokePuff(seam+.00001,seed,index,count,.5,1);
 expect(before.opacity).toBeLessThan(.0001);expect(after.opacity).toBeLessThan(.0001);
 expect(before.width).toBeGreaterThan(after.width);
 expect(before.y).toBeGreaterThan(after.y);
});
test("12,000 deterministic fire presentation scenarios: bounded quality, finite optical puff envelopes",()=>{
 let seed=0x5a2731;
 const r=()=>{seed=(Math.imul(seed,1664525)+1013904223)|0;return (seed>>>0)/4294967296;};
 let checked=0;
 for(let i=0;i<12000;i++){
  const d=r()*60,low=i%2===0,strong=i%3===0,storm=r(),time=r()*200000,x=r()*8000-4000,z=r()*8000-4000,s=fireSeed(x,z);
  const detail=fireDetail(d,low,strong),caps=firePoolCaps(low);
  const p=smokePuff(time,s,i%detail.puffs,detail.puffs,storm,.5+r()*1.8);
  const f=fireFlamePlacement(i%detail.flames,detail.flames,1+r()*4,s,time),pulse=firePulse(time,s);
  if(![p.age,p.opacity,p.x,p.z,p.y,p.width,p.height,f.x,f.z,f.width,f.height,pulse].every(Number.isFinite)||
    p.age<0||p.age>=1||p.opacity<0||p.opacity>1||p.width<=0||p.height<=0||p.y<=0||
    p.width>5.1||p.height>6.1||detail.flames>caps[0]||detail.puffs>caps[2]||
    low&&detail.slices!==3||!low&&(d<10?detail.slices!==7:d<20?detail.slices!==5:detail.slices!==3))
      throw Error("fire presentation sample "+i);
  checked++;
 }
 expect(checked).toBe(12000);
 expect(firePoolCaps(true).reduce((a,b)=>a+b,0)).toBeLessThan(firePoolCaps(false).reduce((a,b)=>a+b,0));
},30000);

test("buoyant embers are bounded continuous cosmetic motion, fade at recycling seam",()=>{
 let count=0;
 for(let i=0;i<10000;i++){
   const scale=.6+(i%13)*.06,seed=(i%97)/97,time=i*.071;
   const e=fireEmber(time,seed,i%12,12,(i%31)/30,scale);
   expect([e.x,e.y,e.z,e.alpha,e.size,e.angle].every(Number.isFinite)).toBe(true);
   expect(e.alpha).toBeGreaterThanOrEqual(0);expect(e.alpha).toBeLessThanOrEqual(1);
   expect(e.size).toBeGreaterThan(0);expect(e.size).toBeLessThan(.13);
   expect(e.y).toBeGreaterThan(0);expect(e.y).toBeLessThan(4.5);
   count++;
 }
 expect(count).toBe(10000);
 const a=fireEmber(0,0,0,12,0,1);
 expect(a.alpha).toBe(0);
});
