import { describe,expect,it } from "vitest";
import { fillPressure,pressureCount,pressureLocalLimit } from "../src/config/pressure";
import { localPath } from "../src/config/localPath";

describe("finite density cohorts",()=>{
  it("keeps a failed/partial zone open, retaining tickets through save and reload",()=>{
    let records=new Set<string>(), token="pressure:5:-8";
    expect(fillPressure(records,token,4,10,9,()=>false)).toBe(0);
    expect(records.size).toBe(0);
    let consumed:number[]=[];
    const spawn=(n:number)=>{consumed.push(n);return true;};
    expect(fillPressure(records,token,4,2,9,n=>n%2===0&&spawn(n))).toBe(2);
    expect(records.has(token)).toBe(false);
    records=new Set(JSON.parse(JSON.stringify([...records])));
    expect(fillPressure(records,token,4,12,9,spawn)).toBe(2);
    expect(consumed).toEqual([0,2,1,3]);
    expect([...records]).toEqual([token]);
    expect(fillPressure(records,token,4,20,9,spawn)).toBe(0);
  });
  it("separates all bands and respects the streamed local cap",()=>{
    const bands=["quiet","roaming","dense","hotspot"] as const;
    for(let i=1;i<bands.length;i++)
      expect(pressureCount(bands[i],0)).toBeGreaterThan(pressureCount(bands[i-1],1));
    expect(pressureCount("hotspot",1)).toBeLessThan(pressureLocalLimit);
  });
});
describe("nearby path routing",()=>{
  it("goes around an obstacle instead of crossing it diagonally",()=>{
    const safe=({x,z}:{x:number,z:number})=> !(x>=2&&x<=4&&Math.abs(z)<2);
    const path=localPath({x:.5,z:.5},{x:6.5,z:.5},safe);
    expect(path.at(-1)).toEqual({x:6.5,z:.5});
    expect(path.every(safe)).toBe(true);
    expect(path.some(p=>Math.abs(p.z)>2)).toBe(true);
  });
  it("chooses a reachable frontier for an inaccessible target and stalls without a path",()=>{
    const wall=({x}:{x:number})=>x<2;
    const path=localPath({x:.5,z:.5},{x:6.5,z:.5},wall);
    expect(path.at(-1)).toEqual({x:1.5,z:.5});
    expect(localPath({x:.5,z:.5},{x:6.5,z:.5},()=>false)).toEqual([]);
  });
});
