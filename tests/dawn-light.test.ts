import {expect,test} from "vitest";
import {valleyLight} from "../src/config/valleyLight";
import {terrainLight} from "../src/config/terrainLight";
import {localLightPower,outdoorEnergy} from "../src/config/physicalLighting";
import {flashlightOptics,flashlightPose} from "../src/config/flashlight";

test("both golden hours are bright, distinct and weather-dependent",()=>{
 const dawn=valleyLight(6.95,0),dusk=valleyLight(18.2,0),noon=valleyLight(12,0);
 expect(dawn.sunrise).toBeGreaterThan(.85);
 expect(dusk.sunset).toBeGreaterThan(.95);
 expect(noon.warmth).toBeLessThan(.02);
 expect(valleyLight(6.95,1).warmth).toBeLessThan(dawn.warmth*.3);
 const a=terrainLight(6.95,1,0),b=terrainLight(18.2,1,0);
 expect(a.key[2]).toBeGreaterThan(b.key[2]);
 expect(a.haze).toBeGreaterThan(.3);
 expect(b.haze).toBeGreaterThan(.3);
 expect(outdoorEnergy(6.95,0,1).key).toBeGreaterThan(2);
 expect(outdoorEnergy(18.2,0,1).key).toBeGreaterThan(2);
 expect(outdoorEnergy(0,0,1).environment).toBeLessThan(outdoorEnergy(12,0,1).environment);
});
test("flashlight is a normalized forward-facing beam which follows elevation",()=>{
 const flat=flashlightPose(2,3,Math.PI/2,0,()=>4);
 const upper=flashlightPose(2,3,Math.PI/2,3,()=>4);
 const uphill=flashlightPose(2,3,Math.PI/2,0,(x)=>4+x*.15);
 expect(flat.x).toBeGreaterThan(2);
 expect(flat.dx).toBeGreaterThan(.9);
 expect(flat.dy).toBeLessThan(0);
 expect(Math.hypot(flat.dx,flat.dy,flat.dz)).toBeCloseTo(1);
 expect(upper.y-flat.y).toBeCloseTo(3);
 expect(uphill.dy).toBeGreaterThan(flat.dy);
 expect(flashlightOptics.innerAngle).toBeLessThan(flashlightOptics.angle);
 expect(localLightPower("flashlight")/16).toBeGreaterThan(2);
});
