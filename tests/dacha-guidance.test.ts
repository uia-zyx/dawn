import {expect,test} from "vitest";
import {dachaGuidance,dachaUnavailable,type DachaCondition} from "../src/config/dachaDrive";
const ready:DachaCondition={hp:160,fuel:100,fire:0,waterlog:0,exploded:false};
test("an unavailable mission car cannot point to an unreachable exit or instruct the player to drive",()=>{
 for(const [patch,why] of [
  [{fuel:0},"Топливо закончилось"],[{waterlog:.95},"Двигатель залит"],
  [{wreckKind:"flooded"},"Двигатель залит"],[{fire:9},"Машина горит"],
  [{wreckKind:"burned"},"Машина разбита"],[{wreckKind:"crushed"},"Машина разбита"],
  [{hp:0},"Машина разбита"],[{exploded:true},"Машина разбита"],
 ] as [Partial<DachaCondition>,string][]){
  const car={...ready,...patch};
  expect(dachaUnavailable(car)).toBe(true);
  for(const seated of [false,true]){
   const guide=dachaGuidance(car,seated);
   expect(guide.traveling).toBe(false);expect(guide.place).toBe("Машина не на ходу");
   expect(guide.hint).toContain(why);expect(guide.contact).toBe(guide.hint);
   expect(guide.contact).toContain("[J]");expect(guide.contact).toContain("верните машину");
   expect(guide.contact.includes("[E]")).toBe(seated);
   expect(guide.contact).not.toContain("Езжайте");
  }
 }
});
test("normal parked and seated goals retain original guidance, impact never requests more driving",()=>{
 expect(dachaGuidance(ready,false)).toMatchObject({traveling:false,place:"Машина у обочины",contact:"Подойдите к синей машине и сядьте [E]"});
 expect(dachaGuidance(undefined,false)).toEqual(dachaGuidance(ready,false));
 expect(dachaGuidance(ready,true)).toMatchObject({traveling:true,place:"Дорога на дачу",contact:"Езжайте к выезду из города"});
 expect(dachaGuidance(ready,true,true)).toMatchObject({traveling:false,place:"Авария"});
 expect(dachaGuidance({ ...ready,fuel:0 },true,true).contact).not.toContain("верните машину");
});
