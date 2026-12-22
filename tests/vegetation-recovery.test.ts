import {expect,test} from "vitest";
import {brushBatch,brushExtent,brushLife,stepBrush,tileKey,type BrushField} from "../src/config/brushSpread";
import {growVegetationClock,RecoveryQueue,recoverySpan} from "../src/config/vegetationRecovery";

test("offscreen fire crosses an arbitrary storage boundary but never hops a game barrier",()=>{
  const origin={x:31.5,z:20.5};
  const f:BrushField={cells:[{...origin,born:0}],started:0,burned:1,nextSpread:.72};
  let recorded=new Set([tileKey(origin.x,origin.z)]);
  for(let t=1;t<=72;t++){
    const wave=stepBrush(origin,f,(x,z)=>x<48&&!recorded.has(tileKey(x,z)),t,0,0);
    expect(wave.length).toBeLessThanOrEqual(brushBatch);
    expect(f.cells.every(c=>t-c.born<=brushLife)).toBe(true);
    for(const c of wave){
      expect(c.x).toBeLessThan(48);
      recorded.add(tileKey(c.x,c.z));
    }
  }
  expect([...recorded].some(k=>Number(k.split(",")[0])>=32)).toBe(true);
  expect(f.burned).toBeGreaterThan(240);
  expect(f.burned).toBeLessThanOrEqual(brushExtent);
  expect(f.burned).toBe(recorded.size);
});
test("rain ends grass spread even when the player is away",()=>{
  const origin={x:0.5,z:0.5};
  const field={cells:[{...origin,born:0}],started:0,burned:1,nextSpread:0};
  expect(stepBrush(origin,field,()=>true,1,1,.75)).toEqual([]);
  expect(stepBrush(origin,field,()=>true,6,4,.9)).toEqual([]);
  expect(field.cells).toHaveLength(0);
});
test("queue round-trips old ash/flattened grass and expiry is bounded",()=>{
  const q=new RecoveryQueue();
  q.put("0,0","flat",recoverySpan.flat);
  q.put("0,0","ash",recoverySpan.ash);
  q.put("13,2","flat",recoverySpan.flat+1);
  const resumed=new RecoveryQueue();
  for(const [id,type,due] of JSON.parse(JSON.stringify(q.records())))resumed.put(id,type,due);
  const out:string[]=[];
  resumed.expire(100,16,(id,kind)=>out.push(id+kind));
  expect(out).toEqual(["13,2flat"]);
  expect(resumed.has("0,0")).toBe(true);
  for(let i=1;i<=2000;i++)resumed.put(i+",0","flat",83);
  let work=0;
  resumed.expire(600,16,()=>work++);
  expect(work).toBe(16);
  expect(resumed.has("0,0")).toBe(true);
  resumed.expire(600,2500,(id,kind)=>out.push(id+kind));
  expect(out).toContain("0,0ash");
  expect(q.has("0,0")).toBe(true);
  expect(growVegetationClock(20,40,1,8)).toBeGreaterThan(growVegetationClock(20,40,0,8));
  expect(growVegetationClock(20,40,2,-4)).toBeLessThan(growVegetationClock(20,40,0,8));
});
