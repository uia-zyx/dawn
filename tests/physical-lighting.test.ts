import {expect,test} from "vitest";
import {localLightPower,outdoorEnergy} from "../src/config/physicalLighting";
import {skyRadianceProfile,skySample} from "../src/config/skyRadiance";
test("clouds reduce direct irradiance and increase diffuse bounce; night retains a small key",()=>{
 const clear=outdoorEnergy(12,0,1),rain=outdoorEnergy(12,1,.6),night=outdoorEnergy(0,0,1);
 expect(rain.key).toBeLessThan(clear.key*.55);
 expect(rain.fill).toBeGreaterThan(clear.fill);
 expect(night.key).toBeLessThan(clear.key*.1);
 for(const x of [clear,rain,night])expect(Object.values(x).every(v=>v>0&&Number.isFinite(v))).toBe(true);
});
test("inverse-square local sources have meaningful power at their operating ranges",()=>{
 expect(localLightPower("street")/(4.3**2)).toBeGreaterThan(3);
 expect(localLightPower("headlight",2)/100).toBeGreaterThan(2);
 expect(localLightPower("fire")/9).toBeGreaterThan(1);
 expect(localLightPower("headlight",0)).toBe(0);
});
test("clear sunset has a directional environment reflection lobe, no panorama",()=>{
 const p=skyRadianceProfile(18.0,0);
 const a=skySample(-p.ray.x,-p.ray.y,-p.ray.z,p);
 const b=skySample(p.ray.x,-p.ray.y,p.ray.z,p);
 expect(a[0]).toBeGreaterThan(b[0]);
});
