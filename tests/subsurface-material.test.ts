import { describe,expect,it } from "vitest";
import { foliageThicknessPixels,transmissionProfiles,foliageTransmissionAtlas } from "../src/config/subsurfaceProfiles";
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

it("varies the optical thickness of each blade and never transmits through bark",()=>{
 const width=16*4,height=4,tile=4,rgba=new Uint8ClampedArray(width*height*4).fill(200);
 const atlas=foliageTransmissionAtlas(rgba,width,height,tile);
 const read=(x:number,y:number)=>[...atlas.slice((y*width+x)*4,(y*width+x)*4+4)];
 const tip=read(9,0),base=read(9,3);
 expect(tip[0]).toBeLessThan(base[0]);
 expect(tip[2]).toBeGreaterThan(base[2]);
 expect(tip[1]).toBe(0);
 for(let y=0;y<height;y++)for(let x=13*tile;x<15*tile;x++){
   expect(read(x,y)).toEqual([255,0,0,255]);
 }
});
