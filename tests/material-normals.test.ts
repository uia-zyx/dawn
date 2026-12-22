import {expect,test} from "vitest";
import {buildMaterialNormalAtlas,materialHeight,materialNormalLayers,normalMapSize} from "../src/config/materialNormals";
test("height sources are tiled and distinct across semantic layers",()=>{
 for(const name of materialNormalLayers){
  for(const [u,v] of [[.12,.2],[-.7,.1],[.48,.99]]){
   expect(materialHeight(name,u,v)).toBeCloseTo(materialHeight(name,u+1,v-1),8);
   expect(materialHeight(name,u,v)).toBeGreaterThanOrEqual(0);
   expect(materialHeight(name,u,v)).toBeLessThanOrEqual(1);
  }
 }
 const profiles=materialNormalLayers.map(name=>Array.from({length:32},(_,i)=>materialHeight(name,i/32,i*.037)).map(x=>x.toFixed(5)).join(","));
 expect(new Set(profiles).size).toBe(materialNormalLayers.length);
});
test("linear RGBA normal/height encoding is deterministic, unit normals, and bounded",()=>{
 const size=64,a=buildMaterialNormalAtlas(size),b=buildMaterialNormalAtlas(size);
 expect(a.length).toBe(size*size*4*materialNormalLayers.length);
 expect(a).toEqual(b);
 const layer=(i:number)=>a.slice(i*size*size*4,(i+1)*size*size*4);
 const slopes:number[]=[];
 for(let k=0;k<materialNormalLayers.length;k++){
   const data=layer(k);let energy=0;
   for(let p=0;p<data.length;p+=4){
     const n=[data[p],data[p+1],data[p+2]].map(v=>2*v/255-1);
     expect(Math.hypot(...n)).toBeCloseTo(1,2);
     expect(n[2]).toBeGreaterThan(.6);
     energy+=n[0]*n[0]+n[1]*n[1];
   }
   slopes.push(energy/(size*size));
 }
 expect(slopes[3]).toBeGreaterThan(slopes[0]*2);
 expect(slopes[0]).toBeGreaterThan(slopes[8]*10);
 expect(slopes[1]).toBeGreaterThan(slopes[8]*8);
 expect(normalMapSize).toBe(128);
});
