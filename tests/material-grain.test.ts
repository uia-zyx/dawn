import {expect,test} from "vitest";
import { materialGrain, mineralSamplingGLSL } from "../src/engine/materialGrain";
import { urbanGroundGLSL } from "../src/engine/urbanMaterials";
test("seamless independent channels for granite, concrete and asphalt",()=>{
  const vals=[new Set<number>(),new Set<number>(),new Set<number>()];
  let different=0;
  for(let i=0;i<32;i++)for(let j=0;j<32;j++){
    const u=i/32,v=j/32,m=materialGrain(u,v);
    expect(materialGrain(u+1,v)).toEqual(m);
    expect(materialGrain(u,v-1)).toEqual(m);
    m.forEach((v,k)=>{expect(v).toBeGreaterThanOrEqual(0);expect(v).toBeLessThanOrEqual(255);vals[k].add(v);});
    if(m[0]!==m[1]&&m[1]!==m[2]&&m[0]!==m[2])different++;
  }
  expect(different).toBeGreaterThan(900);
  for(const s of vals)expect(s.size).toBeGreaterThan(70);
});
test("cliffs use three projections; only small plaza pavers get procedural joints",()=>{
  expect(mineralSamplingGLSL).toContain("dawnDomain(p.zy)");
  expect(mineralSamplingGLSL).toContain("dawnRotate(d.jac*px.zy)");
  expect(mineralSamplingGLSL).toContain("dawnRotate(warpedXZ)");
  expect(mineralSamplingGLSL).toContain("dawnDomain(p.xy)");
  expect(mineralSamplingGLSL).toContain("dawnRotate(d.jac*py.xy)");
  expect(urbanGroundGLSL).toContain("joints*plaza");
  expect(urbanGroundGLSL).toContain("fine.b");
  expect(urbanGroundGLSL).toContain("fine.g");
});

test("translated GLSL uses explicit mip gradients and no WGSL-reserved macro identifier",()=>{
  expect(mineralSamplingGLSL).not.toMatch(/\bmacro\b/);
  expect(mineralSamplingGLSL.match(/textureGrad\(/g)).toHaveLength(3);
  expect(mineralSamplingGLSL).not.toContain("texture2D(");
  expect(urbanGroundGLSL.match(/textureGrad\(/g)).toHaveLength(2);
  expect(urbanGroundGLSL).not.toContain("fwidth(");
});
