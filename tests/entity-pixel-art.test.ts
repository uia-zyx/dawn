import {test,expect} from "vitest";
import {entityPixelStyle,entityPixelProfiles} from "../src/config/entityPixelArt";
test("pixel treatment is limited to actor and vehicle materials, keeps world scenery unchanged",()=>{
  expect(entityPixelStyle({x:0,z:0,hp:100,step:0})).toBe("human");
  expect(entityPixelStyle({x:0,z:0,fuel:0,hp:0})).toBe("vehicle");
  expect(entityPixelStyle({vehicleVisual:true})).toBe("vehicle");
  expect(entityPixelStyle({hp:10,floor:1})).toBe("none");
});
test("artistic texels have stable model-space scale and vehicle panels use larger cells",()=>{
  expect(entityPixelProfiles.human.metres).toBeGreaterThan(.04);
  expect(entityPixelProfiles.vehicle.metres).toBeGreaterThan(entityPixelProfiles.human.metres);
  expect(entityPixelProfiles.vehicle.metres).toBeLessThan(.2);
});
