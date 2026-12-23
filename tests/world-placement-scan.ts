/** Standalone exhaustive generator scan, also called by regular unit tests.
 * node_modules/.bin/esbuild tests/world-placement-scan.ts --bundle --platform=node --format=cjs --outfile=/tmp/dawn-layout.cjs
 * DAWN_LAYOUT_STANDALONE=1 DAWN_LAYOUT_VARIANTS=262144 DAWN_LAYOUT_INFRA_EVERY=29 DAWN_LAYOUT_JSON=/tmp/dawn-layout.json node /tmp/dawn-layout.cjs
 */
import {writeFileSync} from "node:fs";
import {planVillage,villageHouseClearance} from "../src/engine/villagePlan";
import {infrastructureClearance,infrastructureTypes,planInfrastructure} from "../src/engine/infrastructurePlan";

import {sample} from "../src/engine/scenery";
import {hubAt as sectorHub} from "../src/config/expedition";
import type {Point} from "../src/engine/types";


export function runPlacementScan(){
    const n=Number(process.env.DAWN_LAYOUT_VARIANTS??256);
    // For large scans the majority can focus on the cheap village generator,
    // with an independent, broad sample of complete network generation.
    const infraEvery=Number(process.env.DAWN_LAYOUT_INFRA_EVERY??1);
    const planHub=(seed:number,a:number,b:number)=>infraEvery===1?sectorHub("placement-"+seed,a,b):
      ({x:a*1024+Math.round(sample(seed,a,b,1991)*240-120),z:b*1024+Math.round(sample(seed,a,b,1992)*240-120)});
    const totals={variantPairs:n,infraEvery,infrastructurePlans:0,actualGeneratorCalls:0,villages:0,houses:0,
      infrastructure:0,poles:0,spans:0,housePairs:0,violations:0,repeatedPlans:0,profiles:[0,0,0,0]};
    for(let i=0;i<n;i++){
      const a=i%19-9,b=Math.floor(i/19)%19-9,seed=(Math.imul(i+1,0x9e3779b1)^0x85ebca6b)>>>0;
      const hub=planHub(seed,a,b),ends=[planHub(seed,a+1,b),planHub(seed,a,b+1),
        planHub(seed,a-1,b),planHub(seed,a,b-1)];
      const profile=i%4; totals.profiles[profile]++;
      const shore=(x:number,z:number)=>profile===0?8:profile===1?Math.abs(z-hub.z-120)-20:
        profile===2?Math.abs(x-hub.x+160)-16:Math.abs(z-hub.z+.37*(x-hub.x)-50)-8;
      const highway=(x:number,z:number,r:number)=>ends.some(e=>{
        const dx=e.x-hub.x,dz=e.z-hub.z,t=Math.max(0,Math.min(1,((x-hub.x)*dx+(z-hub.z)*dz)/(dx*dx+dz*dz)));
        return Math.hypot(x-hub.x-t*dx,z-hub.z-t*dz)<r;
      });
      const local=(x:number,z:number,r:number)=>profile===3&&Math.abs(z-hub.z-85)<r&&Math.abs(x-hub.x)<290;
      const protectedSite={x:hub.x+72,z:hub.z+72,radius:13,floors:5};
      const okay=(p:Point,r:number)=>!highway(p.x,p.z,r+10)&&!local(p.x,p.z,r+4)&&
        Math.max(Math.abs(p.x-protectedSite.x),Math.abs(p.z-protectedSite.z))>r+protectedSite.radius+4&&
        [-r,r].every(x=>[-r,r].every(z=>shore(p.x+x,p.z+z)>3));
      const v=planVillage(seed,a,b,hub,okay);totals.actualGeneratorCalls++;
      const occupied=v?[protectedSite,{...v.camp,radius:7},...v.houses.map(h=>({...h,radius:5.5}))]:[protectedSite];
      const runInfra=i%infraEvery===Math.floor(i/infraEvery)%Math.min(infraEvery,4);
      const p=runInfra?planInfrastructure(seed,a,b,hub,ends,occupied,shore,highway,local):undefined;
      if(p){totals.actualGeneratorCalls++;totals.infrastructurePlans++;}
      const fail=(reason:string)=>{totals.violations++;throw new Error(reason+" variant "+i+" seed "+seed);};
      if(v){
        totals.villages++;totals.houses+=v.houses.length;
        if(!okay(v.camp,6))fail("camp clearance");
        for(let j=0;j<v.houses.length;j++){
          const h=v.houses[j];if(!okay(h,7))fail("house clearance");
          for(let k=0;k<j;k++){totals.housePairs++;if(!villageHouseClearance(h,v.houses[k]))fail("blocked lane");}
        }
      }
      if(p){
      totals.infrastructure+=p.places.length;totals.poles+=p.poles.length;totals.spans+=p.spans.length;
      const poles=new Set(p.poles.map(v=>v.x+","+v.z));
      if(poles.size!==p.poles.length)fail("duplicate poles");
      for(const q of p.places){
        if(highway(q.x,q.z,infrastructureTypes[q.infrastructure].gap+8)||local(q.x,q.z,infrastructureTypes[q.infrastructure].gap+5))fail("POI road overlap");
      }
      for(const q of p.poles){
        if(local(q.x,q.z,4.35)||p.places.some(s=>!infrastructureClearance(s,q,1.4)))fail("blocked pole");
      }
      for(const s of p.spans)if(!poles.has(s.a.x+","+s.a.z)||!poles.has(s.b.x+","+s.b.z)||
        Math.hypot(s.a.x-s.b.x,s.a.z-s.b.z)>98)fail("unsupported cable");
      }
      if(i%1024===0){
        if(JSON.stringify(v)!==JSON.stringify(planVillage(seed,a,b,hub,okay))||
           p&&JSON.stringify(p)!==JSON.stringify(planInfrastructure(seed,a,b,hub,ends,occupied,shore,highway,local)))fail("not deterministic");
        totals.repeatedPlans+=p?2:1;totals.actualGeneratorCalls+=p?2:1;
      }
    }
    if(!(totals.villages>n*.5))throw Error("village coverage");
    if(!(totals.infrastructure>totals.infrastructurePlans))throw Error("infrastructure coverage");
    if(process.env.DAWN_LAYOUT_JSON)writeFileSync(process.env.DAWN_LAYOUT_JSON,JSON.stringify(totals,null,2));
    console.log("placement generation",totals);
    return totals;
}
if(process.env.DAWN_LAYOUT_STANDALONE==="1")runPlacementScan();
