import { describe,expect,it } from "vitest";
import { foliageThicknessPixels,transmissionProfiles } from "../src/config/subsurfaceProfiles";
describe("PBR transmission data",()=>{
  it("uses a single 16-pixel linear atlas mask and keeps wood opaque",()=>{
    const mask=foliageThicknessPixels();
    expect(mask).toHaveLength(16*4);
    for(const i of [13,14])expect(mask[i*4+2]).toBe(0);
    expect(mask[2]).toBeGreaterThan(mask[1*4+2]);
    for(const i of [1,2,3,7,9,15])expect(mask[i*4+2]).toBeGreaterThan(0);
    expect([...mask].every((v,i)=>i%4!==3||v===255)).toBe(true);
  });
  it("has warm skin and green leaf diffusion; software renderer preserves reduced transmission",()=>{
    const {skin,foliage}=transmissionProfiles;
    expect(skin.distance[0]).toBeGreaterThan(skin.distance[1]);
    expect(foliage.distance[1]).toBeGreaterThan(foliage.distance[0]);
    for(const p of [skin,foliage]){
      expect(p.low).toBeGreaterThan(0);
      expect(p.low).toBeLessThan(p.intensity);
      expect(p.max).toBeGreaterThan(p.min);
    }
  });
});
