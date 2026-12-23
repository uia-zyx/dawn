import {describe,it,expect} from "vitest";
import {chooseBackend,parseRenderer} from "../src/config/backendChoice";
import {generate,expandAround,pruneRegion,terrainRegionContext,setCampBasin} from "../src/engine/region";
import {episodeMap,planEpisode} from "../src/engine/episodeLayout";
import {sampleStaticTerrain,samplesMatchRegion} from "../src/engine/terrainSampling";

describe("browser renderer selection",()=>{
  it("keeps WebGL available, including software GPUs and explicit choice",()=>{
    expect(parseRenderer(null)).toBe("auto");expect(parseRenderer("bogus")).toBe("auto");
    expect(chooseBackend("auto",{available:true,software:false})).toBe("webgpu");
    expect(chooseBackend("webgpu",{available:true,software:true})).toBe("webgl");
    expect(chooseBackend("webgpu",{available:false,software:false})).toBe("webgl");
    expect(chooseBackend("webgl",{available:true,software:false})).toBe("webgl");
  });
});
describe("static terrain worker parity",()=>{
  for(const seed of ["dawn","winter"]){
    it(`samples entire ${seed} chunks independently of load order`,()=>{
      generate(seed);planEpisode(seed,true);const context=terrainRegionContext();
      const p=episodeMap!.center;
      const chunks=[[0,0],[-34,-31],[Math.floor(p.x/32),Math.floor(p.z/32)],[132,177]];
      const expected=chunks.map(([cx,cz])=>{expandAround({x:cx*32+16,z:cz*32+16});return sampleStaticTerrain(cx,cz);});
      generate(seed);setCampBasin(context.basin,context.active);
      for(let i=chunks.length-1;i>=0;i--){const [cx,cz]=chunks[i],center={x:cx*32+16,z:cz*32+16};expandAround(center);pruneRegion(center);
        const result=sampleStaticTerrain(cx,cz);expect(samplesMatchRegion(cx,cz,result)).toBe(true);expect(result).toEqual(expected[i]);}
    },30000);
  }
});
