import {describe,it,expect} from "vitest";
import {writeFileSync} from "node:fs";
import {heldItemArt,heldPartPosition} from "../src/config/heldItemArt";
import {infrastructureArt,infraModelTypes} from "../src/engine/infrastructureArt";
import {surfaceSpecs} from "../src/config/pbrSurfaces";

describe("cosmetic geometry audit",()=>{
  it("checks all six distinct silhouettes, bounded, material-tagged models",()=>{
    const signatures=new Set<string>();
    for(let i=0;i<6;i++) {
      const near=heldItemArt(i,true),far=heldItemArt(i,false);
      expect(near.length).toBeGreaterThanOrEqual(far.length);
      expect(near.length).toBeLessThan(14);
      expect(far.length).toBeGreaterThanOrEqual(3);
      signatures.add(JSON.stringify(near.map(p=>[p.x,p.y,p.z,p.w,p.h,p.d])));
    }
    expect(signatures.size).toBe(6);
    for(const t of infraModelTypes){
      const high=infrastructureArt(t,true,8,-2),low=infrastructureArt(t,false,8,-2);
      expect(high.length).toBeGreaterThan(low.length);
      expect(high.length).toBeLessThan(72);
    }
  });
  it("executes 60,000 reproducible model and coordinate-transform scenarios",()=>{
    let state=0x9f753f5b;const rand=()=>((state=(Math.imul(state,1664525)+1013904223)|0)>>>0)/4294967296;
    let items=0,world=0,failures=0,maxItem=0,maxInfra=0,parts=0;
    for(let i=0;i<30000;i++){
      const n=i%6,detail=Math.floor(i/6)%2===0,art=heldItemArt(n,detail),pitch=(rand()-.5)*Math.PI*2;
      const grip={x:rand()*1.8-.9,y:rand()*1.7,z:rand()*1.5-.3};
      maxItem=Math.max(maxItem,art.length);
      let valid=art===heldItemArt(n,detail);
      for(const p of art){
        const q=heldPartPosition(p,grip,pitch),length=Math.hypot(p.y,p.z);
        valid&&=p.w>0&&p.h>0&&p.d>0&&p.surface in surfaceSpecs&&p.color>=0&&p.color<=0xffffff&&
          [q.x,q.y,q.z].every(Number.isFinite)&&Math.abs(Math.hypot(q.y-grip.y,q.z-grip.z)-length)<1e-10&&
          Math.abs(q.x-grip.x-p.x)<1e-10;
        parts++;
      }
      failures+=Number(!valid);items++;
    }
    for(let i=0;i<30000;i++){
      const kind=infraModelTypes[i%6],detail=Math.floor(i/6)%2===0,x=Math.floor(rand()*400000)-200000,z=Math.floor(rand()*400000)-200000;
      const art=infrastructureArt(kind,detail,x,z),same=infrastructureArt(kind,detail,x,z);
      let valid=art.length===same.length&&art.length>0&&art.length<=72;
      maxInfra=Math.max(maxInfra,art.length);
      for(let j=0;j<art.length;j++){
        const p=art[j],q=same[j];
        valid&&=p.x===q.x&&p.y===q.y&&p.z===q.z&&p.w===q.w&&p.h===q.h&&p.d===q.d&&p.color===q.color&&p.surface===q.surface&&p.angle===q.angle&&p.pitch===q.pitch;
        valid&&=p.w>0&&p.h>0&&p.d>0&&p.surface in surfaceSpecs&&p.color>=0&&p.color<=0xffffff&&
          [x+p.x,p.y,z+p.z,p.w,p.h,p.d,p.angle,p.pitch].every(Number.isFinite)&&p.y>=0&&p.y<=18&&
          Math.abs(p.x)<2.5&&Math.abs(p.z)<2.5;
        parts++;
      }
      failures+=Number(!valid);world++;
    }
    const report={seed:"0x9f753f5b",scenarios:items+world,heldPoseCases:items,infrastructureCases:world,renderedPartChecks:parts,
      failures,maxHeldParts:maxItem,maxInfrastructureParts:maxInfra,criteria:["finite positive geometry","valid PBR category and palette","pose preserves distances","coordinate-stable model","part count and bounds"]};
    if(process.env.DAWN_MODEL_AUDIT_OUT)writeFileSync(process.env.DAWN_MODEL_AUDIT_OUT,JSON.stringify(report,null,2)+"\n");
    console.log("MODEL AUDIT",JSON.stringify(report));
    expect(failures).toBe(0);
    expect(items+world).toBe(60000);
  },90000);
});
