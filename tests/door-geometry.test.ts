import {describe,expect,it} from "vitest";
import {doorBlocks,doorLayout,doorLeaf,doorPosts,doorSweepOccupied,easedDoor,wallSegments} from "../src/engine/doorGeometry";
describe("centered building entries",()=>{
  for(const r of [4,5,5.5,6,6.5,7,9,10,12])it("has a centered real doorway for radius "+r,()=>{
    for(const side of [false,true]){
      const segments=wallSegments(r,side,true);
      expect(segments.filter(p=>p.type==="door")).toEqual([{type:"door",along:0,span:2}]);
      expect(segments.filter(p=>p.type!=="door").every(p=>Math.abs(p.along)-p.span/2>=1-1e-10)).toBe(true);
      const blocks=segments.sort((a,b)=>a.along-b.along);
      for(let i=1;i<blocks.length;i++)expect(blocks[i].along-blocks[i].span/2).toBeCloseTo(blocks[i-1].along+blocks[i-1].span/2,8);
    }
  });
  it("keeps all old integer-even wall segment positions",()=>{
    expect(wallSegments(6,false,true).map(p=>p.along).sort((a,b)=>a-b)).toEqual([-6,-4,-2,0,2,4,6]);
    expect(wallSegments(6,true,true).map(p=>p.along).sort((a,b)=>a-b)).toEqual([-4,-2,0,2,4]);
  });
});
describe("real hinge leaf and collisions",()=>{
  for(const w of [2,.4])for(const side of [-1,1])it("turns toward interior and frees central passage",()=>{
    const o={x:22,z:-9,w,d:w===2?.4:2,height:2.6};
    const layout=doorLayout(o),closed=doorLeaf(o,side,0),open=doorLeaf(o,side,1);
    expect(doorBlocks(o,side,0,o,.38)).toBe(true);
    expect(doorBlocks(o,side,1,o,.38)).toBe(false);
    expect(doorBlocks(o,side,1,open,.38)).toBe(true);
    expect(doorBlocks(o,side,1,doorPosts(o)[0],.38)).toBe(true);
    expect(layout.horizontal?(open.z-o.z)*side:(open.x-o.x)*side).toBeLessThan(0);
    expect(closed.w).toBeCloseTo(open.w);
    expect(doorSweepOccupied(o,side,1,doorLeaf(o,side,.5),.30)).toBe(true);
    expect(doorSweepOccupied(o,side,1,{x:o.x+9,z:o.z+9},.30)).toBe(false);
  });
  it("easing has continuous endpoints and half-way progress",()=>{
    expect(easedDoor(-1)).toBe(0);
    expect(easedDoor(.5)).toBe(.5);
    expect(easedDoor(1.3)).toBe(1);
    expect(easedDoor(.1)).toBeLessThan(.1);
  });
});
