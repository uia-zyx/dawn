import {expect,test} from "vitest";
import {groundTriangle,groundWinterMask} from "../src/engine/groundProfile";
import {winterSurface} from "../src/config/surfaceWinter";
import {generate,expandAround,terrain} from "../src/engine/region";
test("micro-relief winter mask follows actual terrain diagonal and never inherits ash",()=>{
 const k=8*33+19,a=Array(33*33*3).fill(0);
 const corners=[[.1,.2,1],[.6,.4,1],[.3,.8,1],[1,.9,1]];
 for(const [i,n] of [k,k+33,k+1,k+34].entries())for(let c=0;c<3;c++)a[n*3+c]=corners[i][c];
 for(let i=0;i<=20;i++)for(let j=0;j<=20;j++){
  const u=i/20,v=j/20;
  const expected=[0,1].map(c=>groundTriangle(corners[0][c],corners[1][c],corners[2][c],corners[3][c],u,v));
  expect(groundWinterMask(a,k,u,v)).toEqual(expected);
 }
 const blank=Array(33*33*3).fill(0);for(let n=2;n<blank.length;n+=3)blank[n]=1;
 expect(groundWinterMask(blank,k,.4,.7)).toEqual([0,0]);
});
test("real North Pass micro-relief gets underlying snow while lowland remains identical",()=>{
 generate("dawn");
 const ranges=[{x:368224,z:-42048},{x:-160,z:-96}];
 const stats=ranges.map(({x,z})=>{
  expandAround({x:x+16,z:z+16});
  const mask:number[]=[];
  for(let i=0;i<=32;i++)for(let j=0;j<=32;j++){
   const t=terrain(x+i,z+j);
   mask.push(...winterSurface(t.h,t.snowline,!!t.massif),0);
  }
  let strong=0,partial=0,frost=0,zero=0;
  for(let i=1;i<31;i+=2)for(let j=1;j<31;j+=2){
   const [snow,cold]=groundWinterMask(mask,i*33+j,.53,.74);
   if(snow>.75)strong++;else if(snow>.05)partial++;
   if(cold>.05)frost++;else if(snow===0&&cold===0)zero++;
  }
  return {strong,partial,frost,zero};
 });
 expect(stats[0].strong+stats[0].partial).toBeGreaterThan(0);
 expect(stats[0].frost).toBeGreaterThan(0);
 expect(stats[1]).toEqual({strong:0,partial:0,frost:0,zero:225});
},30000);
