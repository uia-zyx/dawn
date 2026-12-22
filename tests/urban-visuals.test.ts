import {expect,test} from "vitest";
import {drawUrbanGroundFace,drawUrbanRoof,drawUrbanStorey,urbanSkin,type BuildingFace} from "../src/engine/urbanArchitecture";
import {citySurface,citySurfaceSubtype,streetMaterial,urbanSurfaceWeights} from "../src/engine/urbanMaterials";

test("city skins are deterministic and distinguish brick, panel, office masonry and glass",()=>{
  const results=new Set<string>();
  for(let i=0;i<80;i++){
    const seed=3187,x=i*24.5,z=i*31.7,kind=i%3+14;
    const s=urbanSkin(seed,x,z,kind,kind===16);
    expect(s).toEqual(urbanSkin(seed,x,z,kind,kind===16));
    expect(s.wall).not.toBe(s.glass);
    results.add(s.style);
  }
  expect(results).toEqual(new Set(["glass","brick","municipal","panel"]));
});

test("roof/facade geometry uses bounded voxels, with fewer pieces in the distant LOD",()=>{
  for(const kind of [14,15,16]){
    const radius=12,style=urbanSkin(101,24,75,kind,kind===16);
    const near:number[][]=[],far:number[][]=[];
    const sink=(a:number[][]):BuildingFace=>(...args)=>{a.push(args);};
    for(let i=1;i<9;i++){
      drawUrbanStorey(sink(near),101,24,75,radius,i,style,1,true,true,false,true);
      drawUrbanStorey(sink(far),101,24,75,radius,i,style,1,false,true,false,true);
    }
    drawUrbanRoof(sink(near),101,24,75,radius,25.2,style,true);
    drawUrbanRoof(sink(far),101,24,75,radius,25.2,style,false);
    expect(near.length).toBeLessThan(980);
    expect(far.length).toBeLessThan(near.length*.80);
    expect(near.every(([x,y,z,w,h,d])=>[x,y,z,w,h,d].every(Number.isFinite)&&Math.min(w,h,d)>0)).toBe(true);
    // Door-open render emits only the traversable sill, not a blocking facade.
    const door:number[][]=[];
    drawUrbanGroundFace(sink(door),style,2,.4,"door",true,false,.5);
    expect(door).toHaveLength(1);
    expect(door[0][4]).toBeLessThan(.10);
  }
});

test("city ground keeps paved subtypes separate without leaking into turf or water",()=>{
  const defs=Object.values(citySurface);
  expect(new Set(defs).size).toBe(5);
  for(const m of Object.values(streetMaterial))
    expect(urbanSurfaceWeights(m.subtype)).toEqual([0,m.subtype,1,0]);
  expect(citySurfaceSubtype("park")).toBe(0);
  expect(citySurfaceSubtype(undefined)).toBe(0);
  expect(citySurfaceSubtype("asphalt")).toBe(citySurface.asphalt);
  expect(citySurfaceSubtype("sidewalk")).toBe(citySurface.slab);
  expect(citySurfaceSubtype("parkPath")).toBe(citySurface.paving);
  expect(streetMaterial.zebra.subtype).toBe(citySurface.paint);
  expect(streetMaterial.asphalt.tint).not.toBe(streetMaterial.pavement.tint);
});
