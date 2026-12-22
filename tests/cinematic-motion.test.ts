import { expect, test } from "vitest";
import { campWard, ferryFrame, radioFrame } from "../src/config/filmBlocking";

test("the bedside shot establishes the room before Nina arrives and reacts", () => {
  const opening = campWard(0, false);
  const approach = campWard(0.23, false);
  const arrived = campWard(0.52, false);
  const alert = campWard(0.9, false);
  expect(opening.eyesOpen).toBe(false);
  expect(approach.walking).toBe(true);
  expect(approach.ninaX).toBeLessThan(opening.ninaX);
  expect(arrived.ninaX).toBeCloseTo(alert.ninaX);
  expect(arrived.walking).toBe(false);
  expect(arrived.ninaYaw).not.toEqual(alert.ninaYaw);
  expect(arrived.camera[2]).toBeLessThan(opening.camera[2]);
});

test("the radio finds the station before it lights up and animates the signal", () => {
  const search = radioFrame(0.1, false);
  const locked = radioFrame(0.35, false);
  expect(search.onAir).toBe(false);
  expect(search.carrier).toBe(0);
  expect(locked.onAir).toBe(true);
  expect(locked.search).toBe(1);
  expect(locked.carrier).toBeGreaterThan(0.5);
  expect(radioFrame(0.8, false).camera[2]).toBeLessThan(locked.camera[2]);
});

test("the boat and person approach the dock, with stable reduced-motion staging", () => {
  const opening = ferryFrame(0, false);
  const arrival = ferryFrame(0.74, false);
  expect(arrival.ferryZ).toBeGreaterThan(opening.ferryZ);
  expect(arrival.personZ).toBeLessThan(opening.personZ);
  expect(arrival.walking).toBe(false);
  for (const track of [campWard, radioFrame, ferryFrame]) {
    expect(track(0, true)).toEqual(track(1, true));
    expect(track(0, false).camera).not.toEqual(track(1, false).camera);
  }
});

test("the waking patient sits up from the hips, with a timed nurse reach",()=>{
  const start=campWard(0,false),middle=campWard(.57,false),end=campWard(1,false);
  expect(start.patientPitch).toBeLessThan(-1.3);
  expect(start.sit).toBe(0);
  expect(middle.gesture).toBeGreaterThan(.95);
  expect(end.patientHipY).toBe(start.patientHipY);
  expect(end.patientHipZ).toBe(start.patientHipZ);
  expect(end.patientPitch).toBeGreaterThan(-.25);
  expect(end.gesture).toBe(0);
  expect(end.walkAmount).toBe(0);
});
