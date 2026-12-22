import { describe, expect, it } from "vitest";
import { bodyGeometry } from "../src/engine/bodyGeometry";
describe("faceted voxel character geometry",()=>{
  it("uses broad planar cube faces, small bevels and fewer triangles",()=>{
    const shape=bodyGeometry();
    expect(shape.positions.length/3).toBe(96);
    expect(shape.indices.length/3).toBe(44);
    expect(Math.max(...shape.positions)).toBeCloseTo(.5);
    expect(Math.min(...shape.positions)).toBeCloseTo(-.5);
    // 24 vertices belong to the six large axial cube faces, not a sphere.
    expect(shape.normals.filter(v=>Math.abs(v)===1)).toHaveLength(24);
    const corner=shape.positions.slice(0,3);
    expect(corner.filter(n=>Math.abs(n)>.46)).toHaveLength(3);
  });
  it("is watertight, hard-edged at seams and front-facing in Babylon",()=>{
    const {positions:p,normals:n,indices}=bodyGeometry();
    const vertex=(a:number[],i:number)=>a.slice(i*3,i*3+3);
    const groups=new Map<string,Set<string>>(),edges=new Map<string,number>();
    const key=(a:number[])=>a.map(v=>v.toFixed(5)).join(",");
    for(let i=0;i<p.length/3;i++){
      const norm=vertex(n,i),k=key(vertex(p,i)),old=groups.get(k)??new Set<string>();
      expect(Math.hypot(...norm)).toBeCloseTo(1);
      old.add(key(norm));groups.set(k,old);
    }
    expect([...groups.values()].every(g=>g.size>=3)).toBe(true);
    for(let i=0;i<indices.length;i+=3){
      const [a,b,c]=indices.slice(i,i+3).map(j=>vertex(p,j));
      const u=b.map((value,k)=>value-a[k]),v=c.map((value,k)=>value-a[k]);
      const cross=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
      expect(cross.reduce((d,w,k)=>d+w*a[k],0)).toBeLessThan(0);
      for(const [x,y] of [[a,b],[b,c],[c,a]]){
        const edge=[key(x),key(y)].sort().join(":");
        edges.set(edge,(edges.get(edge)??0)+1);
      }
    }
    expect([...edges.values()].every(count=>count===2)).toBe(true);
  });
});
