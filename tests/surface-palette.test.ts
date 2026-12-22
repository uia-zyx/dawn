import {expect,test} from "vitest";
import {mixSurface,surfaceDetail,surfaceWeights,tintSurface,vegetationCover,vegetationPalette} from "../src/engine/surfacePalette";
const field={edge:30,road:20,h:1,wet:false,forest:0,patch:.2};
test("ground and grass share their palette without grass on paving, ash, or mountain surfaces",()=>{
  const cover=vegetationCover(field,"open");
  expect(cover).toBeGreaterThan(.7);
  const p=vegetationPalette(field,"open",cover);
  expect(p.ground).toBe(mixSurface(p.soil,tintSurface(p.leaf,.91),cover));
  expect(vegetationCover({...field,surface:"asphalt"},"open")).toBe(0);
  expect(vegetationCover({...field,surface:"park"},"open")).toBeGreaterThan(.7);
  expect(vegetationCover({...field,edge:-1},"open")).toBe(0);
  expect(vegetationCover({...field,road:3.9},"open")).toBe(0);
  expect(vegetationCover(field,"snow")).toBe(0);
  expect(vegetationCover(field,"rock")).toBe(0);
  expect(vegetationCover(field,"open",.7)).toBe(0);
});
test("cover fades gradually at roads, shores and buildings",()=>{
  for(const distance of [4.1,4.7,5.3,5.9,6.5]) {
    expect(vegetationCover({...field,road:distance},"open")).toBeLessThan(vegetationCover({...field,road:distance+.3},"open"));
  }
  expect(vegetationCover({...field,edge:1},"shore")).toBeLessThan(vegetationCover({...field,edge:2},"shore"));
  const v=vegetationCover(field,"forest",2);
  expect(v).toBeGreaterThan(0);
  expect(v).toBeLessThan(vegetationCover(field,"forest",4));
});
test("surface masks are bounded, complementary, and interpolate without seams",()=>{
  expect(surfaceWeights(0,0,1)).toEqual([0,0,1,0]);
  expect(surfaceWeights(0,1,0)).toEqual([0,1,0,0]);
  expect(surfaceWeights(1,1,1)).toEqual([1,0,0,0]);
  for(let i=0;i<20;i++){
    const s=surfaceWeights(i/19,.24,.31);
    expect(s.reduce((a,b)=>a+b,0)).toBeCloseTo(1);
    expect(Math.min(...s)).toBeGreaterThanOrEqual(0);
  }
  const values=new Set<number>();
  for(let i=0;i<16;i++)for(let j=0;j<16;j++){
    const x=i/16,y=j/16,p=surfaceDetail(x,y);
    expect(p).toEqual(surfaceDetail(x+1,y-1));
    expect(p.every(c=>c>=0&&c<=255)).toBe(true);
    values.add(p[0]);
  }
  expect(values.size).toBeGreaterThan(40);
});
