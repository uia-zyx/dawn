import {expect,test} from "vitest";
import {ashCoverage,ashSurfaceAllowed,markGrass} from "../src/engine/grassMarks";
test("contiguous legacy ash marks have a uniform material interior, with feathered boundaries only",()=>{
 const marks=new Set<string>();
 for(let x=-3;x<=3;x++)for(let z=-3;z<=3;z++)markGrass(marks,x+","+z,"ash");
 for(let x=-2;x<=3;x++)for(let z=-2;z<=3;z++)expect(ashCoverage(marks,x,z)).toBe(1);
 expect(ashCoverage(marks,-3,0)).toBe(.5);expect(ashCoverage(marks,-3,-3)).toBe(.25);
 expect(ashCoverage(marks,-4,0)).toBe(0);
 markGrass(marks,"12,12","flat");expect(ashCoverage(marks,12,12)).toBe(0);
});
test("streamed chunk edge and negative coordinates use one world-space ash mask",()=>{
 const marks=new Set<string>();
 markGrass(marks,"31,-1","ash");markGrass(marks,"32,-1","ash");
 expect(ashCoverage(marks,32,0)).toBe(.5);
 expect(ashCoverage(marks,32,-1)).toBe(.5);
 expect(ashCoverage(marks,33,0)).toBe(.25);
});

test("even invalid legacy ash records cannot paint paved roads or foundations",()=>{
 expect(ashSurfaceAllowed(false,false,5)).toBe(true);
 expect(ashSurfaceAllowed(true,false,5)).toBe(false);
 expect(ashSurfaceAllowed(false,true,5)).toBe(false);
 expect(ashSurfaceAllowed(false,false,.1)).toBe(false);
 expect(ashSurfaceAllowed(false,false,5,true)).toBe(false);
 for(const kind of ["asphalt","sidewalk","crossing","parkPath","plaza","promenade"])
   expect(ashSurfaceAllowed(false,false,5,false,kind)).toBe(false);
 expect(ashSurfaceAllowed(false,false,5,false,"park")).toBe(true);
});
