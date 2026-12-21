import {expect,test} from "vitest";
import {grassAtlasSlot,grassBlades} from "../src/engine/grassTexture";
import {grassMark,markGrass} from "../src/engine/grassMarks";
import {inFloorOpening,stairApproach,stepZ} from "../src/engine/stairPlan";
test("grass texture variants are seeded and leave tree and crop atlas slots intact",()=>{
 const a=grassBlades(44,false,false);
 expect(a).toEqual(grassBlades(44,false,false));
 expect(a).not.toEqual(grassBlades(45,false,false));
 expect(a).not.toEqual(grassBlades(44,false,true));
 expect([0,1,2,3].map(tile=>grassAtlasSlot(tile,11,1,1))).toEqual([0,1,2,3]);
 for(const tile of [4,5])
   expect(new Set(Array.from({length:64},(_,i)=>grassAtlasSlot(tile,17,i*.21,19-i)))).toEqual(new Set([tile,tile+2]));
});
test("footsteps persist as flattened grass; ash supersedes the flattened mark",()=>{
 const marks=new Set(["crate:x"]);
 expect(markGrass(marks,"3,-2","flat")).toBe(true);
 expect(markGrass(marks,"3,-2","flat")).toBe(false);
 expect(grassMark(marks,"3,-2")).toBe("flat");
 expect(markGrass(marks,"3,-2","ash")).toBe(true);
 expect(markGrass(marks,"3,-2","flat")).toBe(false);
 expect(grassMark(new Set(JSON.parse(JSON.stringify([...marks]))),"3,-2")).toBe("ash");
 expect(marks.has("crate:x")).toBe(true);
});
test("companion stair entries match alternating flights and stop on landings",()=>{
 const site={x:100,z:200};
 expect(stairApproach(site,1,2)).toMatchObject({lower:1,direction:1,start:0,x:97.2,z:204.44});
 expect(stairApproach(site,2,1)).toMatchObject({lower:1,direction:-1,start:1,x:97.2,z:199.56});
 expect(stepZ(2,0)).toBe(0);
 expect(stepZ(2,1)).toBe(4);
 expect(inFloorOpening(site,2,{x:97.2,z:202})).toBe(true);
 expect(inFloorOpening(site,2,{x:97.2,z:199.66})).toBe(false);
 expect(inFloorOpening(site,1,{x:97.2,z:202})).toBe(false);
});
