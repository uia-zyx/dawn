import {expect,test} from "vitest";
import {streetEmitter,streetLens,parkLampAge} from "../src/engine/streetFixture";
import {sample,seedKey} from "../src/engine/scenery";

test("street light uses the lens position and fixture ground elevation",()=>{
  const base=(x:number,z:number)=>.37*x-.19*z;
  const seed=seedKey("dawn");
  for(const type of ["lamp","parkLamp","lighthouse"]){
    for(const [x,z,height] of [[-216,-116.25,4.4],[-31.9,32.01,3.8],[189,29,3.6]]){
      const o={type,x,z,height};
      const lens=streetLens(o,seed,true)!;
      const emitter=streetEmitter(o,seed,true,base)!;
      expect(emitter.x).toBe(x+lens.dx);expect(emitter.z).toBe(z);
      expect(emitter.baseY).toBe(base(x,z));
      expect(emitter.y).toBe(lens.y-lens.drop);
      expect(lens.dx).toBe(type==="parkLamp"?.62:type==="lamp"?-1.6:0);
      expect(lens.y).toBe(type==="parkLamp"?height-.12:type==="lamp"?4.55:9);
      expect(emitter.y).toBeGreaterThan(3);
      if(type==="parkLamp")expect(emitter.y).toBeLessThan(lens.y-lens.h*.5);
    }
  }
  expect(streetLens({type:"tree",x:0,z:0,height:5},seed,true)).toBeUndefined();
});
test("ruined park fixtures share missing-head decision with geometry, peaceful layout unchanged",()=>{
 let missing=0,live=0;
 for(const name of ["dawn","winter","slope","city"]){
  const seed=seedKey(name);
  for(let i=0;i<1000;i++){
   const o={type:"parkLamp",x:i*.37-210,z:47-i*.19,height:3.8};
   const old=sample(seed,o.x,o.z,9942);
   expect(parkLampAge(seed,o,false)).toBe(old);
   expect(parkLampAge(seed,o,true)).toBe(0);
   const broken=old>=.81;
   const lens=streetLens(o,seed,false),emitter=streetEmitter(o,seed,false,()=>4);
   expect(lens===undefined).toBe(broken);expect(emitter===undefined).toBe(broken);
   expect(streetLens(o,seed,true)).toBeDefined();
   expect(streetEmitter(o,seed,true,()=>4)).toBeDefined();
   if(broken)missing++;else live++;
  }
 }
 expect(missing).toBeGreaterThan(500);expect(live).toBeGreaterThan(3000);
 console.log("LAMP_FIXTURE_AUDIT",JSON.stringify({missing,live,total:missing+live}));
});
import {streetOptics,streetAttenuation} from "../src/config/streetOptics";
test("hood bounds local near-field energy while retaining downward light",()=>{
 const {radius,leakage}=streetOptics;
 for(let i=1;i<=2000;i++){
   const d=i/100, d2=d*d;
   let last=-1;
   for(let j=0;j<=20;j++){
     const c=j/10-1, factor=streetAttenuation(d2,c,radius,leakage);
     expect(factor).toBeGreaterThanOrEqual(last);
     expect(factor).toBeLessThanOrEqual(1);
     expect(factor/d2).toBeLessThanOrEqual(1/(radius*radius));
     last=factor;
   }
 }
 expect(streetAttenuation(3.41**2,1,radius,leakage)).toBeGreaterThan(.98);
 expect(streetAttenuation(.316**2,0,radius,leakage)).toBeLessThan(.011);
 expect(streetAttenuation(4,-1,radius,leakage)).toBeLessThan(.025);
});
