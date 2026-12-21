import {expect,test} from "vitest";
import {planEncounters} from "../src/config/encounters";
import {canPlaceTrailCamp} from "../src/engine/campPlacement";
import {expandAround,generate,terrain} from "../src/engine/region";
import {sectorSpan} from "../src/engine/villagePlan";

test("trail encounters are reproducible, varied and excluded from the capital",()=>{
  for(const seed of ["dawn","Аврора","9"]){
    const unique=new Set<string>(), kinds=new Set<string>();
    for(let a=-9;a<=9;a++)for(let b=-9;b<=9;b++){
      const sites=planEncounters(seed,a,b,()=>true);
      expect(sites).toEqual(planEncounters(seed,a,b,()=>true));
      expect(sites.length).toBeLessThanOrEqual(2);
      if(Math.abs(a)<=1&&Math.abs(b)<=1)expect(sites).toHaveLength(0);
      for(const s of sites){
        expect(unique.has(s.id)).toBe(false);
        unique.add(s.id);
        kinds.add(s.kind);
      }
    }
    expect(kinds).toEqual(new Set(["hearth","outlaws","abandoned"]));
  }
  expect(planEncounters("dawn",9,9,()=>false)).toEqual([]);
});

test("real generation produces all three kinds of dry roadside camps",()=>{
  const seed="dawn";
  generate(seed);
  const camps=[];
  for(const [a,b] of [[3,3],[-4,3],[6,-4],[-5,0]]){
    expandAround({x:a*sectorSpan,z:b*sectorSpan});
    for(let x=a-1;x<=a+1;x++)for(let z=b-1;z<=b+1;z++){
      camps.push(...planEncounters(seed,x,z,canPlaceTrailCamp));
    }
  }
  expect(camps.length).toBeGreaterThan(10);
  expect(new Set(camps.map(s=>s.kind))).toEqual(new Set(["hearth","outlaws","abandoned"]));
  for(const s of camps){
    const t=terrain(s.x,s.z);
    expect(t.edge).toBeGreaterThan(4);
    expect(t.road).toBeGreaterThan(5);
    expect(t.wet).toBe(false);
  }
},16000);
