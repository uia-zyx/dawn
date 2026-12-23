import {expect,test} from "vitest";
import {artDirection,detailVisibility,foliagePigment} from "../src/config/artDirection";
import {vegetationCover,vegetationPalette} from "../src/engine/surfacePalette";
import {cinematicGrade} from "../src/config/cinematicGrade";
import {filmGrainIntensity} from "../src/config/filmGrain";
test("foliage pigments retain their shapes and relative values with a narrower tonal range",()=>{
  expect(foliagePigment(211)).toBe(211);
  expect(foliagePigment(80)).toBeGreaterThan(80);
  expect(foliagePigment(255)).toBeLessThan(255);
  expect(foliagePigment(240)-foliagePigment(160)).toBeLessThan(60);
  for(let i=1;i<=255;i++)expect(foliagePigment(i)).toBeGreaterThanOrEqual(foliagePigment(i-1));
});
test("fine texture detail is filtered by its projected footprint, not by blurring the scene",()=>{
  expect(detailVisibility(0)).toBe(1);
  expect(detailVisibility(.018)).toBe(1);
  expect(detailVisibility(.11)).toBe(0);
  expect(detailVisibility(.2)).toBe(0);
  expect(detailVisibility(.04)).toBeGreaterThan(detailVisibility(.08));
  expect(artDirection.soilNormal).toBeGreaterThan(.6);
  expect(artDirection.entityLightBands).toBeLessThan(.35);
});
test("grass and earth retain closely related pigment and restrained film grade",()=>{
  for(const kind of ["open","forest","shore","marsh"] as const)for(const patch of [-.6,0,.7]){
    const t={edge:20,road:20,h:1,wet:false,forest:0,patch};
    const p=vegetationPalette(t,kind,vegetationCover(t,kind));
    for(const n of [0,8,16]){
      expect(Math.abs(((p.mat>>n)&255)-((p.ground>>n)&255))).toBeLessThan(35);
    }
  }
  expect(cinematicGrade(12,0).contrast).toBeLessThan(1.11);
  expect(filmGrainIntensity("high",false)).toBeLessThan(2);
});
