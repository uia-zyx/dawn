import {expect,test} from "vitest";
import {cardNormal} from "../src/config/vegetationLighting";
import {flashlightOptics,flashlightPose} from "../src/config/flashlight";
import {localLightPower} from "../src/config/physicalLighting";
test("grass volume normals remain normalized, above ground and have a broad side response",()=>{
 for(let a=0;a<Math.PI*2;a+=.17)for(const t of [-1.4,-.3,0,.1,1.3,1.5]){
   for(const standing of [false,true])for(const tip of [-1,1]){
     const n=cardNormal(a,t,standing,tip);
     expect(Math.hypot(n.x,n.y,n.z)).toBeCloseTo(1);
     expect(n.y).toBeGreaterThan(.45);
   }
 }
 const mat=cardNormal(0,.05,false,1),blade=cardNormal(0,1.35,true,1);
 expect(mat.y).toBeGreaterThan(.98);
 expect(blade.z).toBeGreaterThan(.74);
});
test("torch covers foliage beyond the hot centre while retaining a soft range falloff",()=>{
 const p=flashlightPose(0,0,Math.PI/2,0,()=>0);
 expect(p.dx).toBeGreaterThan(.9);
 expect(flashlightOptics.angle).toBeGreaterThan(1.3);
 expect(flashlightOptics.innerAngle).toBeLessThan(flashlightOptics.angle*.6);
 expect(localLightPower("flashlight")/(flashlightOptics.reach**2)).toBeGreaterThan(5);
});
