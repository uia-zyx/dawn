import {describe,it,expect} from "vitest";
import {voxelHead} from "../src/config/voxelPerson";
const common={skin:0xd9a980,hair:0x493325,face:1,cut:1};
describe("authored voxel heads",()=>{
  it("uses a single cubical skin face, contiguous jaw, geometric accents",()=>{
    const parts=voxelHead(common,true),body=parts[0];
    expect(body.skin).toBe(true);
    expect(body.w).toBeGreaterThan(.30);
    expect(body.h).toBe(.36);
    expect(body.d).toBeGreaterThan(.30);
    expect(parts[1].y+parts[1].h/2).toBeGreaterThan(body.y-body.h/2);
    expect(parts.filter(p=>p.z>.19&&p.y>0&&p.y<.10).length).toBe(4);
  });
  it("has multiple silhouettes, optional cap and modest detail budget",()=>{
    for(let cut=0;cut<=5;cut++){
      const detailed=voxelHead({...common,cut},true);
      expect(detailed.length).toBeLessThan(20);
      expect(detailed.every(p=>p.w>0&&p.h>0&&p.d>0)).toBe(true);
      const far=voxelHead({...common,cut},false);
      expect(far.length).toBeLessThan(detailed.length);
    }
    const cap=voxelHead({...common,cap:0x455842,hero:true},true);
    expect(cap.some(p=>p.color===0x455842&&p.w>.4)).toBe(true);
    expect(cap.some(p=>p.color===0xa5a17e)).toBe(true);
    expect(voxelHead({...common,cut:4},true).length).toBeLessThan(voxelHead(common,true).length);
  });
});
