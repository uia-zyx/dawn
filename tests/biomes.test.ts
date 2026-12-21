import {expect,test} from "vitest";
import {terrain,generate,villages,expandAround,sites,shore} from "../src/engine/region";
import {habitat,grassHeight,ridgeTone,type Habitat} from "../src/engine/biomes";
import {pressureBand,pressureCount} from "../src/config/pressure";
import {seedKey} from "../src/engine/scenery";
test("wet lowland grass is taller and steep snow exposes a different rock tone",()=>{
 const wet={edge:9,road:12,h:1,wet:true,forest:.2,patch:0};
 expect(habitat(wet)).toBe("marsh");
 expect(grassHeight("marsh",.77)).toBeGreaterThan(grassHeight("forest",.77)*2);
 expect(habitat({...wet,edge:16,h:11,wet:false})).toBe("snow");
 expect(ridgeTone("snow",.78,.5,0)).not.toBe(ridgeTone("snow",.98,.5,0));
 expect(habitat({...wet,edge:15,h:7,wet:false})).toBe("rock");
});
test("rural clusters are reproducible, dry and registered around their camps",()=>{
 const seed="dawn";
 generate(seed);expandAround({x:5214,z:-5139});
 const saved=JSON.stringify(villages.get("5,-5"));
 const villagesAtSeed=[...villages.values()];
 expect(villagesAtSeed.length).toBeGreaterThan(3);
 expect(villagesAtSeed.every(v=>v.houses.length>=3&&shore(v.camp.x,v.camp.z)>8)).toBe(true);
 for(const v of villagesAtSeed){
   expect(v.houses.every(h=>shore(h.x,h.z)>9)).toBe(true);
   expect(v.houses.every(h=>sites.some(s=>s.x===h.x&&s.z===h.z&&s.village===v.id))).toBe(true);
   expect(typeof terrain(v.camp.x,v.camp.z).h).toBe("number");
 }
 generate(seed);expandAround({x:3188,z:-3171});expandAround({x:5214,z:-5139});
 expect(JSON.stringify(villages.get("5,-5"))).toBe(saved);
});
test("all four infected densities occur with bounded counts and stable seed ordering",()=>{
 const seed=seedKey("dawn");
 const bands=new Set<string>();
 const sample=(a:number,b:number,biome:Habitat)=>pressureBand(seed,a,b,biome,a%2===0);
 for(let a=-12;a<12;a++) for(let b=-3;b<3;b++){
  const band=sample(a,b,"forest");bands.add(band);
  expect(sample(a,b,"forest")).toBe(band);
  expect(pressureCount(band,.49)).toBeGreaterThanOrEqual(0);
  expect(pressureCount(band,.999)).toBeLessThanOrEqual(10);
 }
 expect(bands.size).toBe(4);
 expect(pressureCount("quiet",.999)).toBeLessThan(pressureCount("hotspot",0));
});
