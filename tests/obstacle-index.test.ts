import {expect,test} from "vitest";
import {collisionCandidates,invalidateObstacleIndex} from "../src/engine/obstacleIndex";
const objects=Array.from({length:1800},(_,i)=>({x:(i*17%320)/10,z:(i*43%320)/10,w:i%17===0?8:1.2,d:i%19===0?5:1.05,type:i%13===0?"door":"wall",id:i}));
test("candidate index never loses exact collisions or swing reach and preserves order",()=>{
 const owner={},r=.4;
 let before=0,after=0;
 for(let i=0;i<1200;i++){
   const x=(i*41%330)/10-.5,z=(i*67%330)/10-.5;
   const exact=objects.filter(o=>{
     if(o.type==="door"){const reach=Math.max(o.w,o.d)*1.5+r;return Math.abs(x-o.x)<reach&&Math.abs(z-o.z)<reach;}
     const dx=Math.max(Math.abs(x-o.x)-o.w/2,0),dz=Math.max(Math.abs(z-o.z)-o.d/2,0);
     return dx*dx+dz*dz<r*r;
   });
   const candidates=collisionCandidates(owner,objects,x,z,r);
   expect(exact.every(o=>candidates.includes(o))).toBe(true);
   expect(candidates.every((o,n)=>!n||o.id>candidates[n-1].id)).toBe(true);
   before+=objects.length;after+=candidates.length;
 }
 expect(after/before).toBeLessThan(.17);
 console.info("collision candidate ratio",after/before);
});
test("destruction and replacement invalidate, huge radius retains linear fallback",()=>{
 const p={x:1,z:1,w:1,d:1,type:"crate"},q={...p,x:2};
 const chunk={},items=[p];
 expect(collisionCandidates(chunk,items,1,1,.4)).toContain(p);
 items.splice(0,1,q);invalidateObstacleIndex(chunk);
 expect(collisionCandidates(chunk,items,1,1,.4)).toContain(q);
 expect(collisionCandidates(chunk,items,1,1,8)).toBe(items);
});
