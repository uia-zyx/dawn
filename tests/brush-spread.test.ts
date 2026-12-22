import {expect,test} from "vitest";
import {brushBatch,brushLimit,frontier,tileKey,type BrushCell} from "../src/config/brushSpread";
test("game fire advances over connected grass only, never jumps water/road tiles",()=>{
  let cells:BrushCell[]=[{x:.5,z:.5,born:0}];
  const dry=(x:number,z:number)=>Math.floor(x)<4&&Math.abs(z)<5&&Math.abs(x)<4;
  expect(frontier(cells,dry,0)).toEqual([]);
  const first=frontier(cells,dry,1);
  expect(first).toHaveLength(4);cells.push(...first);
  for(let t=2;t<12;t++)cells.push(...frontier(cells,dry,t));
  expect(cells.every(c=>dry(c.x,c.z))).toBe(true);
  expect(cells.length).toBeGreaterThan(30);
  expect(new Set(cells.map(c=>tileKey(c.x,c.z))).size).toBe(cells.length);
  const resumed=JSON.parse(JSON.stringify(cells));
  expect(frontier(resumed,dry,12)).toEqual(frontier(cells,dry,12));
});
test("loaded fire visits at most a bounded number of game tiles per update",()=>{
  const cells:BrushCell[]=[{x:.5,z:.5,born:0}];
  for(let t=1;t<80;t++){
    const step=frontier(cells,()=>true,t);
    expect(step.length).toBeLessThanOrEqual(brushBatch);
    cells.push(...step);
  }
  expect(cells.length).toBe(brushLimit);
});
