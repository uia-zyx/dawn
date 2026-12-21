import { expect,test } from "vitest";
import { carBlocksStep, carOverlaps, distanceToCar } from "../src/engine/carFootprint";

test("the bumper blocks a ground actor and rotates correctly with the body",()=>{
  const north={x:3,z:-2,angle:0};
  expect(carOverlaps(north,3,.3,.38)).toBe(true);
  expect(carOverlaps(north,4.52,-2,.38)).toBe(false);
  const east={...north,angle:Math.PI/2};
  expect(carOverlaps(east,3,.3,.38)).toBe(false);
  expect(carOverlaps(east,5.3,-2,.38)).toBe(true);
});
test("crushed bumpers shrink only their own ends; an adjacent hull still blocks exit",()=>{
  const car={x:0,z:0,angle:0,panels:{front:1,rear:0,left:0,right:0}};
  expect(carOverlaps(car,0,2.1,.38)).toBe(false);
  expect(carOverlaps(car,0,-2.1,.38)).toBe(true);
  expect(carOverlaps({...car,x:3},2.1,0,.4)).toBe(true);
});
test("approaching blocks but an actor already within a hull can step out",()=>{
  const car={x:0,z:0,angle:0};
  expect(carBlocksStep(car,{x:1.55,z:0},1.27,0,.38)).toBe(true);
  expect(carBlocksStep(car,{x:.9,z:0},1.04,0,.38)).toBe(false);
  expect(carBlocksStep(car,{x:.9,z:0},.8,0,.38)).toBe(true);
  expect(distanceToCar(car,0,0)).toBeLessThan(0);
});
