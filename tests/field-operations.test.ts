import { expect, test } from "vitest";
import { initialJourney, planExpedition } from "../src/config/expedition";
import {
  approachArrival,
  fieldSteps,
  operations,
  opPosition,
  ridePrefix,
} from "../src/config/fieldOperations";
test("fifteen existing posts get physical steps across all three chapters", () => {
  const journey = planExpedition("dawn", { x: 1, z: 2 });
  const entries = Object.entries(operations);
  expect(entries).toHaveLength(15);
  expect(new Set(entries.flatMap(([, s]) => s.map((n) => n[0]))).size).toBe(10);
  expect(new Set(entries.map(([n]) => journey[Number(n)].chapter)).size).toBe(
    3,
  );
  for (const [index, steps] of entries) {
    const m = journey[Number(index)];
    expect(fieldSteps(m)).toBe(steps);
    expect(steps.length).toBeGreaterThanOrEqual(2);
    const points = steps.map((_, i) => opPosition(m, i, () => true));
    points.forEach((p, i) => {
      expect(Math.hypot(p.x - m.x, p.z - m.z)).toBeGreaterThan(7);
      if (i)
        expect(
          Math.hypot(p.x - points[i - 1].x, p.z - points[i - 1].z),
        ).toBeGreaterThan(6);
    });
  }
});
test("convoy stops before the objective and leaves route distance and save counters intact", () => {
  const route = planExpedition("dawn", { x: 1, z: 2 });
  const m = route[0],
    goal = m.stops[0],
    arrival = approachArrival(m.trail, goal)!;
  expect(route.at(-1)!.cumulative).toBeGreaterThan(500_000);
  expect(arrival.meters).toBeGreaterThan(10_000);
  expect(
    Math.hypot(arrival.point.x - goal.x, arrival.point.z - goal.z),
  ).toBeGreaterThanOrEqual(95);
  expect(initialJourney()).toMatchObject({ choices: [], walked: 0, driven: 0 });
  expect(ridePrefix(m.index)).toBe("exp-ride:0:");
});

test("a convoy never passes the first required stop when road samples are uneven", () => {
  const trail = [0, 100, 200, 600, 900].map((x) => ({ x, z: 0 }));
  expect(approachArrival(trail, { x: 200, z: 0 })?.point).toEqual({
    x: 100,
    z: 0,
  });
});
