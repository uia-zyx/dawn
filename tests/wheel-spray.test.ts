import {expect,test} from "vitest";
import {wetRoadSprays,fastWheelDust} from "../src/config/wheelSpray";
import {tireSupports} from "../src/config/suspension";
const paved=()=>({road:0,surface:"asphalt",water:0,inside:false});
test("wet pavement sprays originate only at intact physically trailing wheels",()=>{
 const car={x:-143,z:-76,angle:Math.PI/2,speed:5};
 const forward=wetRoadSprays(car,.9,paved);
 expect(forward.map(s=>s.slot)).toEqual([0,2]);
 expect(forward).toHaveLength(2);expect(forward.every(s=>s.count===2)).toBe(true);
 expect(forward.every(s=>s.x<car.x&&s.biasX<0)).toBe(true);
 expect(forward[0].z).toBeGreaterThan(car.z);expect(forward[0].biasZ).toBeGreaterThan(0);
 expect(forward[1].z).toBeLessThan(car.z);expect(forward[1].biasZ).toBeLessThan(0);
 const reverse=wetRoadSprays({...car,speed:-5},.9,paved);
 expect(reverse.map(s=>s.slot)).toEqual([1,3]);expect(reverse.every(s=>s.x>car.x&&s.biasX>0)).toBe(true);
 expect(wetRoadSprays({...car,wheelsLost:1},.9,paved).map(x=>x.slot)).toEqual([2]);
 expect(wetRoadSprays({...car,wheelsLost:5},.9,paved)).toEqual([]);
});
test("no spray when idle, dry, inside, submerged or at an unsealed wheel",()=>{
 const car={x:0,z:0,angle:0,speed:5};
 for(const speed of [0,.5,1.49,-1.49])expect(wetRoadSprays({...car,speed},1,paved)).toEqual([]);
 for(const wetness of [0,.2,.4])expect(wetRoadSprays(car,wetness,paved)).toEqual([]);
 expect(wetRoadSprays(car,1,()=>({road:0,surface:"park",water:0,inside:false}))).toEqual([]);
 expect(wetRoadSprays(car,1,()=>({road:8,water:0,inside:false}))).toEqual([]);
 expect(wetRoadSprays(car,1,()=>({...paved(),inside:true}))).toEqual([]);
 expect(wetRoadSprays(car,1,()=>({...paved(),water:.04}))).toEqual([]);
 expect(wetRoadSprays(car,.9,x=>x<0?paved():{road:8,water:0,inside:false}).map(s=>s.slot)).toEqual([0]);
 expect(wetRoadSprays(car,1,()=>({road:0,water:0,inside:false})).length).toBe(2);
});
test("bounded spray rate, exact support points and direction in 16,000 driving conditions",()=>{
 let count=0;const failures:string[]=[];
 for(let i=0;i<1000;i++)for(let mask=0;mask<16;mask++){
  const angle=i*.127,speed=(i%52-26),wetness=(i%101)/100,car={x:i-700,z:91-i*.3,angle,speed,wheelsLost:mask};
  const result=wetRoadSprays(car,wetness,paved);
  count++;
  if(result.length>2||result.reduce((a,b)=>a+b.count,0)>4||
   result.some(v=>{
    const [side,axle]=tireSupports[v.slot],theta=Math.sign(speed);
    return (mask&(1<<v.slot))!==0||axle*theta>=0||
      Math.abs(v.x-(car.x+side*Math.cos(angle)+axle*Math.sin(angle)))>1e-8||
      Math.abs(v.z-(car.z-side*Math.sin(angle)+axle*Math.cos(angle)))>1e-8||
      v.energy>.4+1.6||v.energy<.4||!Number.isFinite(v.biasX)||!Number.isFinite(v.biasZ)||
      (v.biasX*Math.sin(angle)+v.biasZ*Math.cos(angle))*theta>1e-8;
   }))if(failures.length<10)failures.push(JSON.stringify({car,wetness,result}));
 }
 expect(count).toBe(16000);expect(failures).toEqual([]);
 // At maximum stock speed, at most 4 droplets per 1.6 m; the 0.72 s
 // longest splash lifetime spans at most 12 such bursts, well below Low 96.
 expect(Math.ceil(25/1.6*.72)*4).toBeLessThan(96);
});

test("fast dry-road dust is suppressed on wet road; previous nonweather conditions unchanged",()=>{
 for(const water of [0,.03,.05])for(const mud of [0,.2,.3])for(const speed of [0,5,8,10,-10])for(const wetness of [0,.2,.399,.4,.7,1]){
  const old=water<=.04&&mud<.25&&Math.abs(speed)>8;
  expect(fastWheelDust(water,mud,speed,wetness,paved)).toBe(old&&wetness<.4);
  expect(fastWheelDust(water,mud,speed,wetness,()=>({road:8}))).toBe(old);
 }
});
