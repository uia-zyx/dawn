import {expect,test} from "vitest";
import {approachingChunks,keepStreamChunk,nextBoundarySeconds,streamWorkDue} from "../src/config/chunkPrefetch";

test("walker predicts a collision edge more than three seconds before crossing",()=>{
  expect(approachingChunks(5,16,5,0)).toEqual([]);
  expect(approachingChunks(13,16,5,0)).toEqual([{x:2,z:0},{x:2,z:-1},{x:2,z:1}]);
  expect(nextBoundarySeconds(13,16,5,0)).toBeCloseTo(3.8);
});
test("diagonal preview includes intermediate ring and final corner",()=>{
  const edge=approachingChunks(30,26,10,10);
  expect(edge).toHaveLength(6);
  expect(edge.some(p=>p.x===2&&p.z===-1)).toBe(true);
  expect(edge.some(p=>p.x===2&&p.z===2)).toBe(true);
  expect(new Set(edge.map(p=>p.x+","+p.z)).size).toBe(edge.length);
});
test("negative reverse travel and stopped motion have sensible deadlines",()=>{
  expect(nextBoundarySeconds(-32,0,-6,0)).toBe(0);
  expect(nextBoundarySeconds(-32,0,6,0)).toBeCloseTo(32/6);
  expect(nextBoundarySeconds(0,0,0,0)).toBe(Infinity);
  expect(approachingChunks(0,0,.1,.1)).toEqual([]);
});
test("slow frames cannot starve the optional stages",()=>{
  expect(streamWorkDue(false,.01,2)).toBe(false);
  expect(streamWorkDue(false,.21,2)).toBe(true);
  expect(streamWorkDue(false,.2-1e-12,2)).toBe(true);
  expect(streamWorkDue(false,.19,2)).toBe(false);
  expect(streamWorkDue(false,.01,.5)).toBe(true);
  expect(streamWorkDue(true,.08,2)).toBe(true);
});

const id=(p:{x:number;z:number})=>`${p.x},${p.z}`;
function ring(x:number,z:number){const result:{x:number;z:number}[]=[];
 for(let a=x-1;a<=x+1;a++)for(let b=z-1;b<=z+1;b++)result.push({x:a,z:b});return result;}
function trim<T extends {x:number;z:number}>(items:T[],cx:number,cz:number,future:readonly {x:number;z:number}[]){
 return items.filter(p=>keepStreamChunk(p.x,p.z,cx,cz,future));
}

test("crossing the first diagonal edge retains the final three speculative chunks instead of regenerating them",()=>{
 const prepared=[...ring(0,0),...approachingChunks(30,26,10,10)];
 expect(new Set(prepared.map(id)).size).toBe(15);
 const second=approachingChunks(32.1,28.1,10,10);
 const old=trim(prepared,1,0,[]),next=trim(prepared,1,0,second);
 const final=ring(1,1);
 const missing=(items:{x:number;z:number}[])=>final.filter(p=>!items.some(c=>id(c)===id(p)));
 expect(missing(old).map(id).sort()).toEqual(["0,2","1,2","2,2"]);
 expect(missing(next)).toEqual([]);
 expect(next.length).toBeLessThanOrEqual(15);
});
test("steering to a different edge reclaims obsolete prefetch but keeps the collision ring",()=>{
 const prepared=[...ring(0,0),...approachingChunks(30,16,10,0)];
 expect(prepared.length).toBe(12);
 const other=approachingChunks(30,16,0,10);
 expect(other.length).toBe(3);
 const trimmed=trim(prepared,0,0,other);
 expect(trimmed.map(id).sort()).toEqual(ring(0,0).map(id).sort());
 expect([...trimmed,...other].length).toBe(12);
 const stopped=approachingChunks(30,16,0,0);expect(stopped).toEqual([]);
 // A hard jump uses no prediction and retains only the mandatory region.
 expect(trim(prepared,1,0,[]).every(p=>Math.max(Math.abs(p.x-1),Math.abs(p.z))<=1)).toBe(true);
});
test("straight and diagonal ring retention is bounded on thousands of positive/negative boundary samples",()=>{
 let max=0;
 for(let i=-25;i<=25;i++)for(let j=-25;j<=25;j++)for(const [vx,vz] of [[12,0],[-12,0],[0,12],[0,-12],[10,10],[-10,10],[-10,-10],[10,-10],[0,0]]){
  const x=i+.7,z=j+.4,cx=Math.floor(x/32),cz=Math.floor(z/32),future=approachingChunks(x,z,vx,vz);
  const active=[...ring(cx,cz),...future]; max=Math.max(max,active.length);
  expect(active.length).toBeLessThanOrEqual(15);
  expect(new Set(active.map(id)).size).toBe(active.length);
  expect(trim(active,cx,cz,future)).toEqual(active);
  expect(trim(active,cx,cz,[])).toEqual(ring(cx,cz));
 }
 expect(max).toBe(15);
},30000);


test("fast diagonal lookahead starts early while retaining exactly one grid neighbour per axis",()=>{
 const prepared=approachingChunks(2.1,2.1,16,16);
 expect(prepared).toHaveLength(6);
 expect(prepared.some(p=>p.x===2&&p.z===2)).toBe(true);
 expect(prepared.every(p=>Math.max(Math.abs(p.x),Math.abs(p.z))<=2)).toBe(true);
 const negative=approachingChunks(-2.1,-2.1,-16,-16);
 expect(negative).toHaveLength(6);
 expect(negative.some(p=>p.x===-3&&p.z===-3)).toBe(true);
 // A long diagonal path never asks for a second predicted centre.
 expect(approachingChunks(31,31,16,16).every(p=>p.x<=2&&p.z<=2)).toBe(true);
});
