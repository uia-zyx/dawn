import {expect,test} from "vitest";
import {PointIndex} from "../src/engine/pointIndex";
test("neighbor broad phase includes every nearby actor, and updates moving members",()=>{
 const pts=Array.from({length:250},(_,i)=>({x:(i*17%101)-50,z:(i*43%123)-60,id:i}));
 const index=new PointIndex(7,pts);
 for(let i=0;i<100;i++){
   const q=pts[i],found=[...index.near(q.x,q.z,9)];
   expect(pts.filter(p=>Math.hypot(p.x-q.x,p.z-q.z)<9).every(p=>found.includes(p))).toBe(true);
   expect(found.length).toBeLessThan(80);
 }
 const p=pts[0];p.x=300;p.z=300;index.move(p);
 expect([...index.near(300,300,1)]).toContain(p);
 expect([...index.near(-50,-60,1)]).not.toContain(p);
});
