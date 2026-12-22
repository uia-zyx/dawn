import {expect,test} from "vitest";
import {groundWetnessStep,mudDepth,bogStep,tireSoil,combineWheelSoil,vehicleSpec} from "../src/config/offroad";
import {rutFootprint} from "../src/engine/ruts";
const ground={wet:false,edge:16,road:14,h:1,patch:.58};
test("ground saturates gradually; rain ending does not instantly dry soil",()=>{
  let w=groundWetnessStep(0,1,0,1);
  expect(w).toBeLessThan(.06);
  w=groundWetnessStep(w,1,1,60);
  expect(w).toBeGreaterThan(.9);
  expect(mudDepth(ground,w)).toBeGreaterThan(.50);
  const dry=groundWetnessStep(w,0,0,15);
  expect(dry).toBeGreaterThan(.79);
  expect(mudDepth(ground,dry)).toBeGreaterThan(.40);
  expect(groundWetnessStep(w,0,0,900)).toBeLessThan(.001);
});
test("pavement stays firm and digging is localized to wheel contact",()=>{
  for(const surface of ["asphalt","sidewalk","courtyard","plaza","crossing","promenade","parkPath"])
    expect(mudDepth({...ground,surface},1)).toBe(0);
  expect(mudDepth({...ground,road:1},1)).toBe(0);
  expect(tireSoil(0,.42)).toBe(0);
  expect(tireSoil(.55,.4)).toBeGreaterThan(.99);
  expect(combineWheelSoil([0,1,0,0])).toBeLessThan(combineWheelSoil([1,1,0,0]));
  expect(combineWheelSoil([1,1,1,1])).toBe(1);
});
test("low traction builds sink, idling in a deep rut retains it, rocking and pavement can free the vehicle",()=>{
  let car={sink:0,last:0,release:0}, pickup={...car};
  for(let i=0;i<70;i++){
    car=bogStep(car,.95,1,.5,vehicleSpec("sedan").grip,.02);
    pickup=bogStep(pickup,.95,1,.5,vehicleSpec("pickup").grip,.02);
  }
  expect(car.sink).toBeGreaterThan(pickup.sink);
  for(let i=0;i<150;i++)car=bogStep(car,.95,1,.5,1,.02);
  expect(car.sink).toBeGreaterThan(.9);
  const stuck=bogStep(car,.95,0,0,1,2);
  expect(stuck.sink).toBeGreaterThan(.85);
  const rock=bogStep(stuck,.95,-1,.3,1,.04);
  expect(rock.sink).toBeLessThan(stuck.sink);
  const tap=bogStep(rock,.95,1,.3,1,.04);
  expect(tap.sink).toBeGreaterThan(rock.sink-.05);
  expect(bogStep(tap,0,1,3,1,2).sink).toBe(0);
});

test("contact pressure is conserved over adjacent terrain vertices",()=>{
  const a=rutFootprint(-2.25,4.6,.24);
  expect(a).toHaveLength(4);
  expect(a.reduce((n,p)=>n+p.pressure,0)).toBeCloseTo(.24);
  expect(rutFootprint(0,0,.24)).toEqual([{x:0,z:0,pressure:.24}]);
});
