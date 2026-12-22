import { sequence } from "../src/config/film";
import { expect, test } from "vitest";
import {
  approachCrossing,
  dachaTrafficLane,
  planDachaDrive,
  roadCrashContact,
} from "../src/config/dachaDrive";
const junction = { x: 0, z: 0 };
const street = (x: number, z: number) => ({
  a: junction,
  b: { x, z },
  main: true,
});
const plan = planDachaDrive(
  { x: 0, z: 45 },
  [street(0, 55), street(0, -55), street(20, 0), street(-20, 0)],
  () => true,
);

test("the designated route uses a dry cross junction and leaves actual driving room", () => {
  expect(Math.hypot(plan.park.x, plan.park.z)).toBeGreaterThan(21);
  expect(Math.hypot(plan.exit.x, plan.exit.z)).toBeGreaterThan(20);
  expect(
    Math.abs(plan.cross.x * plan.road.x + plan.cross.z * plan.road.z),
  ).toBeLessThan(0.01);
  const p = { x: 0, z: 9 };
  expect(approachCrossing(p, { x: 0, z: 0 }, plan)).toBe(false);
  expect(approachCrossing(p, { x: 0, z: 5 }, plan)).toBe(false);
  expect(approachCrossing(p, { x: 0, z: -5 }, plan)).toBe(true);
});

test("road contact needs intersecting oriented footprints, not just being at the trigger", () => {
  const sedan = { x: 0, z: 0, angle: 0, style: "sedan" as const };
  const van = { x: 8, z: 0, angle: Math.PI * 0.5, style: "van" as const };
  expect(roadCrashContact(sedan, van)).toBe(false);
  expect(roadCrashContact(sedan, { ...van, x: 2.9 })).toBe(true);
  expect(roadCrashContact(sedan, { ...van, x: 2.9, z: 4.8 })).toBe(false);
});

test("the playable drive hands off only to the recovery scenes", () => {
  expect(sequence(31, [], "").map((t) => t[0])).toEqual(["ward", "receiver"]);
  expect(sequence(31, [], "")[0][2]).toContain("в твою машину врезался фургон");
});

test("normal traffic yields only in the player's lane, not the opposite lane", () => {
  expect(dachaTrafficLane(plan.park, plan)).toBe(true);
  const p = {
    x: plan.park.x - plan.road.z * 3.4,
    z: plan.park.z + plan.road.x * 3.4,
  };
  expect(dachaTrafficLane(p, plan)).toBe(false);
});

import {dachaCrashWreck,dachaUnavailable} from "../src/config/dachaDrive";
test("burned-looking legacy car with remaining HP no longer blocks chapter",()=>{
  const base={hp:160,fuel:100};
  expect(dachaCrashWreck(base)).toBe(false);
  expect(dachaCrashWreck({...base,hp:75,fire:0,wreckKind:"burned"})).toBe(true);
  expect(dachaUnavailable({...base,hp:75,fire:0,wreckKind:"burned"})).toBe(true);
  expect(dachaCrashWreck({...base,hp:0,wreckKind:"crushed"})).toBe(true);
  expect(dachaCrashWreck({...base,exploded:true})).toBe(true);
  expect(dachaCrashWreck({...base,fuel:0})).toBe(false);
  expect(dachaUnavailable({...base,fuel:0})).toBe(true);
});
