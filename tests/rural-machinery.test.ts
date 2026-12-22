import {expect, test} from "vitest";
import { arable, fieldInCell, fieldMachinery, fieldCell, equipmentFootprint, seedKey } from "../src/engine/scenery";
import { atBuilding, generate, terrain, urbanDistricts } from "../src/engine/region";
import { route } from "../src/config/route";

const countryside={edge:9,road:12,h:.5,wet:false};
test("city paving, parks and unbuilt urban parcels never count as workable farmland",()=>{
  expect(arable(countryside)).toBe(true);
  for(const surface of ["asphalt","sidewalk","courtyard","plaza","park","parkPath","promenade","crossing"])
    expect(arable({...countryside,surface})).toBe(false);
  expect(arable({...countryside,urban:true})).toBe(false);
});

test("agriculture respects the full equipment footprint and can choose another rural candidate",()=>{
  const f={x:48,z:48,halfX:24,halfZ:22,crop:"green",vertical:true} as const;
  const all=fieldMachinery(f,()=>countryside,()=>true);
  expect(all.map(m=>m.kind)).toEqual(["tractor","combine"]);
  expect(fieldMachinery(f,()=>({...countryside,urban:true}),()=>true)).toEqual([]);
  const limited=fieldMachinery(f,(x,z)=>({...countryside,urban:x>40&&x<43&&z<34}),()=>true);
  expect(limited).toHaveLength(2);
  expect(limited[0]).not.toEqual(all[0]);
  for(const machine of limited){
    const [w,d]=equipmentFootprint(machine.kind);
    for(const dx of [-w/2,0,w/2])for(const dz of [-d/2,0,d/2])
      expect(machine.x+dx>40&&machine.x+dx<43&&machine.z+dz<34).toBe(false);
  }
  expect(fieldMachinery(f,()=>countryside,()=>false)).toEqual([]);
});

test("the reported Dawn waterfront tractor is no longer generated on courtyard paving",()=>{
  generate("dawn");
  const x=25.5,z=-62.5;
  const t=terrain(x,z);
  expect(t.surface).toBe("courtyard");
  expect(t.urban).toBe(true);
  // This exact point qualified under the pre-fix terrain-only predicate.
  expect(arable({...t,urban:false,surface:undefined})).toBe(true);
  expect(arable(t)).toBe(false);
  const field=fieldInCell(seedKey("dawn"),Math.floor(x/fieldCell),Math.floor(z/fieldCell))!;
  expect(fieldMachinery(field,terrain,()=>true)).toEqual([]);
});

test("real generated urban cores and edge buffers contain no farm machines but nearby rural land retains them",()=>{
  let districts=0,rural=0;
  const clear=(x:number,z:number)=>!atBuilding({x,z},5)&&Math.hypot(x-route[0].x,z-route[0].z)>=28;
  for(const seed of ["dawn","winter","north"]){
    generate(seed);
    const visited=new Set<string>();
    for(const district of urbanDistricts.values()){
      if(district.kind!=="metro")continue;
      districts++;
      const {x,z}=district.hub,extent=district.extent;
      for(let a=Math.floor((x-extent-192)/fieldCell);a<=Math.floor((x+extent+192)/fieldCell);a++){
        for(let b=Math.floor((z-extent-192)/fieldCell);b<=Math.floor((z+extent+192)/fieldCell);b++){
          if(visited.has(a+","+b))continue;
          visited.add(a+","+b);
          const f=fieldInCell(seedKey(seed),a,b);
          if(!f)continue;
          for(const machine of fieldMachinery(f,terrain,clear)){
            rural++;
            const [w,d]=equipmentFootprint(machine.kind);
            for(const dx of [-w/2,0,w/2])for(const dz of [-d/2,0,d/2])
              expect(arable(terrain(machine.x+dx,machine.z+dz))).toBe(true);
            expect(Math.max(Math.abs(machine.x-x),Math.abs(machine.z-z))).toBeGreaterThan(extent+8);
          }
        }
      }
    }
  }
  expect(districts).toBeGreaterThanOrEqual(15);
  expect(rural).toBeGreaterThan(30);
},20000);
