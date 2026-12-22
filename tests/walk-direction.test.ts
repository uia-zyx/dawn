import {expect,test} from "vitest";
import {cursorHeading,walkDirection} from "../src/config/walkDirection";
test("W walks toward the reticle in every quadrant; S/A/D are relative",()=>{
  for(const angle of [0,Math.PI/2,Math.PI,-Math.PI/2,1.7,-2.7]){
    const f=walkDirection(0,1,angle),b=walkDirection(0,-1,angle),
      right=walkDirection(1,0,angle),left=walkDirection(-1,0,angle);
    expect(f.x).toBeCloseTo(Math.sin(angle));expect(f.z).toBeCloseTo(Math.cos(angle));
    expect(b.x).toBeCloseTo(-f.x);expect(b.z).toBeCloseTo(-f.z);
    expect(right.x).toBeCloseTo(-f.z);expect(right.z).toBeCloseTo(f.x);
    expect(left.x).toBeCloseTo(-right.x);expect(left.z).toBeCloseTo(-right.z);
    const diagonal=walkDirection(1,1,angle);
    expect(Math.hypot(diagonal.x,diagonal.z)).toBeCloseTo(1);
  }
  expect(walkDirection(0,1,0,false)).toEqual({x:0,z:-1});
});
test("cursor heading holds at the player's feet and follows a meaningful target",()=>{
  expect(cursorHeading({x:3,z:4},{x:3.01,z:4},1.7)).toBe(1.7);
  expect(cursorHeading({x:3,z:4},{x:5,z:4},0)).toBeCloseTo(Math.PI/2);
});
test("default hybrid mode never reverses left and right as the player aims",()=>{
  for(const angle of [0,Math.PI/2,Math.PI,-Math.PI/2,2.1]){
    expect(walkDirection(-1,0,angle,"hybrid").x).toBe(-1);
    expect(walkDirection(1,0,angle,"hybrid").x).toBe(1);
    expect(walkDirection(1,0,angle,"hybrid").z).toBeCloseTo(0);
    const f=walkDirection(0,1,angle,"hybrid");
    expect(f.x).toBeCloseTo(Math.sin(angle));expect(f.z).toBeCloseTo(Math.cos(angle));
    const d=walkDirection(1,1,angle,"hybrid");
    expect(Math.hypot(d.x,d.z)).toBeLessThanOrEqual(1.00001);
  }
});
