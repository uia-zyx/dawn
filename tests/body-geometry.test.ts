import { describe, expect, it } from "vitest";
import { bodyGeometry } from "../src/engine/bodyGeometry";

describe("rounded character geometry",()=>{
  it("uses a small shared mesh with unit-scale bounds and clipped corners",()=>{
    const shape=bodyGeometry();
    expect(shape.positions.length/3).toBe(96);
    expect(shape.indices.length/3).toBe(108);
    expect(Math.max(...shape.positions)).toBeCloseTo(.5);
    expect(Math.min(...shape.positions)).toBeCloseTo(-.5);
    const corner=shape.positions.slice(0,3);
    expect(corner.filter(n=>Math.abs(n)>.46)).toHaveLength(0);
  });

  it("is watertight, smooth across patch seams and front-facing in Babylon",()=>{
    const {positions:p,normals:n,indices}=bodyGeometry();
    const vertex=(a:number[],i:number)=>a.slice(i*3,i*3+3);
    const groups=new Map<string,number[]>(),edges=new Map<string,number>();
    const key=(a:number[])=>a.map(v=>v.toFixed(5)).join(",");
    for(let i=0;i<p.length/3;i++){
      const norm=vertex(n,i),k=key(vertex(p,i)),old=groups.get(k);
      expect(Math.hypot(...norm)).toBeCloseTo(1);
      if(old)expect(key(norm)).toBe(key(old));
      groups.set(k,norm);
    }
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
