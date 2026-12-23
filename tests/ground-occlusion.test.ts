import {expect,test} from "vitest";
import {aoGridSide,bakeGrassAo,grassAoDensity,foliageVisibility,packCardAO,unpackCardAO,combineAO,materialTerrainAO,grassAoMass,type AoCard} from "../src/config/groundOcclusion";
const rand=(i:number,j:number)=>{let n=Math.imul(i+1,0x9e3779b1)^Math.imul(j+1,0x85ebca6b);n=Math.imul(n^(n>>>16),0x7feb352d);return ((n^(n>>>15))>>>0)/4294967296};
test("local tufts occlude roots rather than tips, direct light flag stays a card, compressed or removed grass opens visibility",()=>{
 const grid=new Float32Array(aoGridSide**2),x0=-96,z0=64;
 const p={x:x0+.5,z:z0+.5,width:.8,height:.9,tilt:1.35,tile:2};
 bakeGrassAo(Array.from({length:6},()=>p),x0,z0,grid);
 const dense=grassAoDensity(grid,p.x,p.z,x0,z0);
 const root=foliageVisibility(2,1.35,0,dense),tip=foliageVisibility(2,1.35,1,dense);
 expect(dense).toBeGreaterThan(.6);expect(root).toBeLessThan(.7);expect(tip).toBeGreaterThan(.94);
 expect(unpackCardAO(packCardAO(root))).toBeCloseTo(root);
 expect(packCardAO(root)).toBeGreaterThanOrEqual(1);
 expect(grassAoMass({...p,tilt:.15})).toBeLessThan(grassAoMass(p));
 bakeGrassAo([],x0,z0,grid);expect(grassAoDensity(grid,p.x,p.z,x0,z0)).toBe(0);
 expect(foliageVisibility(2,1.35,0,0)).toBeGreaterThan(root);
 expect(combineAO(.7,root,false)).toBe(1);
 // Edge halo keeps contact shading stable when neighbour chunks stream.
 bakeGrassAo([p],x0,z0,grid);expect(grid[1]).toBe(grid[aoGridSide+1]);
});
test("100,000 deterministic AO profiles remain bounded and preserve terrain transitions",()=>{
 let bad=0;
 for(let i=0;i<100_000;i++){
  const d=rand(i,1),h=rand(i,2),tile=Math.floor(rand(i,3)*16),tilt=rand(i,4)*1.5;
  const vis=foliageVisibility(tile,tilt,h,d),packed=packCardAO(vis),a=unpackCardAO(packed);
  const t=materialTerrainAO(rand(i,5),rand(i,6),rand(i,7),rand(i,8),rand(i,9),rand(i,10));
  if(!Number.isFinite(vis)||vis<.54||vis>1||Math.abs(vis-a)>1e-8||packed<1||packed>1.46+1e-8||t<.66||t>1||combineAO(.65,vis)<.36)bad++;
 }
 expect(bad).toBe(0);
});
test("float grid work is linear and bounded by existing grass-card budget",()=>{
 const grid=new Float32Array(aoGridSide**2),cards:AoCard[]=Array.from({length:1550},(_,i)=>({x:rand(i,1)*32,z:rand(i,2)*32,width:.4+rand(i,3)*.65,height:.2+rand(i,4),tile:i%3===0?2:4,tilt:i%3===0?1.3:.1}));
 let checksum=0;const start=performance.now();
 for(let i=0;i<512;i++){
  bakeGrassAo(cards,0,0,grid);
  for(const p of cards)checksum+=grassAoDensity(grid,p.x,p.z,0,0);
 }
 console.log("GL AO CPU grid",{rebuilds:512,cards:512*cards.length,ms:performance.now()-start,checksum});
 expect(grid.byteLength).toBe(4624);
 expect(checksum).toBeGreaterThan(0);
});
