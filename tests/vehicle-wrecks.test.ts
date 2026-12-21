import { expect,test } from "vitest";
import {
  advanceVehicleFire, detachesWheel, fireCanStart, lostWheelCount,
  wheelForImpact, wheelHandling,
} from "../src/config/vehiclePhysics";
import { schema } from "../src/config/save";

test("only significant impacts detach a wheel; corners transform with car yaw",()=>{
  expect(detachesWheel(6,.99,true)).toBe(false);
  expect(detachesWheel(17,.70,false)).toBe(true);
  expect(detachesWheel(14,.55,true)).toBe(true);
  expect(detachesWheel(14,.55,false)).toBe(false);
  expect(wheelForImpact(0,-2,3)).toBe(1);
  expect(wheelForImpact(Math.PI/2,3,2)).toBe(1);
  expect(wheelForImpact(0,-2,3,0b10)).toBeUndefined();
  expect(lostWheelCount(0b1101)).toBe(3);
  expect(wheelHandling(0b0010).grip).toBeLessThan(wheelHandling(0).grip);
  expect(wheelHandling(0b1100).pull).toBeGreaterThan(0);
  expect(wheelHandling(0b1111).speed).toBeLessThan(.2);
});
test("heavy dry impacts can ignite; deep water cuts ignition and stops an existing fire",()=>{
  expect(fireCanStart(0,.3,14,.8)).toBe(true);
  expect(fireCanStart(0,.1,18,.95)).toBe(false);
  expect(fireCanStart(.17,50,18,.95)).toBe(false);
  expect(advanceVehicleFire(15,.17,0,.03)).toBe(0);
  expect(advanceVehicleFire(15,0,1,.03)).toBeLessThan(advanceVehicleFire(15,0,0,.03));
});
test("wheel debris, damaged state, and wreck appearance survive a save round trip",()=>{
  const base={x:0,z:0,angle:0,hp:112,maxHp:160,color:0,speed:0,vx:0,vz:0,hitCD:0};
  const damaged={...base,wheelsLost:4,looseWheels:[
    {slot:2,x:1,z:3,height:.41,angle:.5,spin:2,vx:1,vz:0,vy:2,life:5},
  ],wreckKind:"flooded",fire:0};
  expect(schema.shape.cars.parse([base,damaged])).toEqual([{...base,fuel:100},{...damaged,fuel:100}]);
  expect(schema.shape.cars.safeParse([{...base,wheelsLost:16}]).success).toBe(false);
});
