import {expect,test} from "vitest";
import {writeFileSync} from "node:fs";
import {dropUnownedCorners} from "../src/engine/chunkEviction";

test("every possible adjacent occupancy retains exactly the shared height vertices",()=>{
  const size=32,cx=-81,cz=127,x0=cx*size,z0=cz*size;
  const neighbors=[[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
  let baselineCalls=0,optimizedCalls=0;
  let baselineMs=0,optimizedMs=0,comparisons=0;
  for(let mask=0;mask<256;mask++){
    const loaded=new Set<string>();
    for(let i=0;i<8;i++)if(mask&(1<<i))loaded.add((cx+neighbors[i][0])+","+(cz+neighbors[i][1]));
    const original=new Set<string>(),candidate=new Set<string>();
    const has=(a:number,b:number)=>loaded.has(a+","+b);
    const start=performance.now();
    // Exact previous ownership predicate from world.ts.
    for(let i=0;i<=32;i++)for(let j=0;j<=32;j++){
      const px=x0+i,pz=z0+j;
      const vx=Math.floor(px/32),vz=Math.floor(pz/32);
      const xOwners=i===0||i===32?[vx-1,vx]:[vx];
      const zOwners=j===0||j===32?[vz-1,vz]:[vz];
      if(!xOwners.some(a=>zOwners.some(b=>{baselineCalls++;return has(a,b);})))original.add(px+","+pz);
    }
    const mid=performance.now();
    dropUnownedCorners(cx,cz,size,(a,b)=>{optimizedCalls++;return has(a,b);},(px,pz)=>{candidate.add(px+","+pz)});
    const end=performance.now();baselineMs+=mid-start;optimizedMs+=end-mid;
    for(let i=0;i<=32;i++)for(let j=0;j<=32;j++){
      const key=(x0+i)+","+(z0+j);
      if(original.has(key)!==candidate.has(key))throw new Error("corner parity "+mask+" "+key);
      comparisons++;
    }
  }
  expect(comparisons).toBe(278784);
  expect(optimizedCalls).toBeLessThan(8*256+1);
  const report={occupancyMasks:256,vertexComparisons:comparisons,baselineOwnershipQueries:baselineCalls,
    optimizedOwnershipQueries:optimizedCalls,baselineMs,optimizedMs,exactMismatches:0};
  console.log("CHUNK_EVICTION",JSON.stringify(report));
  if(process.env.DAWN_CHUNK_EVICTION_REPORT)writeFileSync(process.env.DAWN_CHUNK_EVICTION_REPORT,JSON.stringify(report,null,2));
},30_000);
