import { expect,test } from "vitest";
import { isClearPatch } from "../src/engine/visibleFrame";
const flat=(rgb:number[])=>Uint8Array.from(Array.from({length:144},()=>[...rgb,255]).flat());
test("identifies a clear fallback sky or a lost context; doesn't mistake fog or dark geometry for it",()=>{
  expect(isClearPatch(flat([97,122,135]),[96,122,136])).toBe(true);
  expect(isClearPatch(flat([0,0,0]),[96,122,136])).toBe(true);
  expect(isClearPatch(flat([105,130,142]),[96,122,136])).toBe(false);
  expect(isClearPatch(flat([12,14,16]),[96,122,136])).toBe(false);
  const texture=flat([97,122,135]);
  texture.set([85,92,120],8);texture.set([85,92,120],124);
  expect(isClearPatch(texture,[96,122,136])).toBe(false);
});
