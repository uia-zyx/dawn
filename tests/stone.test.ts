import {expect,test} from "vitest";
import {VertexData} from "@babylonjs/core/Meshes/mesh.vertexData";
import {cliffStone,mineralGrain,stoneGeometry} from "../src/engine/stone";

test("the mineral albedo tiles consistently and retains useful contrast",()=>{
  const values=new Set<number>();
  for(let i=0;i<32;i++)for(let j=0;j<32;j++){
    const u=i/32,v=j/32;
    const value=mineralGrain(u,v);
    values.add(value);
    expect(mineralGrain(u+1,v)).toBe(value);
    expect(mineralGrain(u,v-1)).toBe(value);
  }
  expect(values.size).toBeGreaterThan(30);
  expect(Math.min(...values)).toBeGreaterThan(155);
  expect(Math.max(...values)).toBeLessThanOrEqual(255);
});
test("seeded boulders are not copies, cap normals face up, and both mesh budgets are bounded",()=>{
  const full=stoneGeometry(515,19,21,.58,.57,.68,"meadow");
  const tiny=stoneGeometry(515,19,21,.58,.57,.68,"meadow",true);
  expect(full).toEqual(stoneGeometry(515,19,21,.58,.57,.68,"meadow"));
  expect(full.vertices).not.toEqual(stoneGeometry(515,20,21,.58,.57,.68,"meadow").vertices);
  expect(full.vertices).not.toEqual(stoneGeometry(515,19,21,.58,.57,.68,"snow").vertices);
  expect(full.triangles.length/3).toBeLessThanOrEqual(35);
  expect(tiny.triangles.length/3).toBeLessThanOrEqual(25);
  for(const geo of [full,tiny]){
    expect(geo.uvs).toHaveLength(geo.vertices.length*2);
    expect(new Set(geo.vertices.map(p=>p[1])).size).toBeGreaterThan(12);
    expect(Math.max(...geo.triangles)).toBeLessThan(geo.vertices.length);
    const normals:number[]=[];
    VertexData.ComputeNormals(geo.vertices.flatMap(p=>p.slice(0,3)),geo.triangles,normals);
    expect(normals.at(-2)).toBeGreaterThan(.8);
    for(let i=0;i<geo.vertices.length-1;i++){
      const [x,,z]=geo.vertices[i];
      expect(normals[i*3]*x+normals[i*3+2]*z).toBeGreaterThan(0);
    }
  }
});
test("mountain strata vary spatially and snow sits on flats more strongly than faces",()=>{
  const filter=(c:number)=>((c>>16)&255)+((c>>8)&255)+(c&255);
  const a=cliffStone(42,5,85,-8,.5,.1,false), b=cliffStone(42,5,86,-8,.5,.1,false);
  expect(a).not.toBe(b);
  expect(filter(cliffStone(42,5,86,-8,1,.1,true))).toBeGreaterThan(filter(cliffStone(42,5,86,-8,.33,.1,true))+100);
});
