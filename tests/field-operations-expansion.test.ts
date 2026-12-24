import { expect, test } from "vitest";
import { expandedOperations } from "../src/config/fieldOperationsExpansion";
import {
  operations,
  fieldSteps,
  opPosition,
} from "../src/config/fieldOperations";
import { planExpedition } from "../src/config/expedition";
import { reachStep, tuningMin, tuningMax } from "../src/config/fieldChallenges";
test("24 authored main operations preserve existing 15 and old post IDs", () => {
  const existing = [2, 3, 7, 10, 14, 18, 26, 29, 34, 41, 50, 53, 57, 65, 68];
  expect(Object.keys(operations)).toHaveLength(39);
  expect(Object.keys(expandedOperations)).toHaveLength(24);
  for (const index of existing)
    expect(expandedOperations[index]).toBeUndefined();
  expect(Object.values(expandedOperations).flat().length).toBe(71);
  for (const chapter of [0, 1, 2])
    expect(
      Object.keys(expandedOperations).filter(
        (n) => Math.floor(+n / 24) === chapter,
      ),
    ).toHaveLength(8);
  const names = new Set<string>();
  const puzzleCounts: Record<string, number> = {};
  for (const steps of Object.values(expandedOperations)) {
    expect(steps.length).toBeGreaterThanOrEqual(2);
    expect(steps.length).toBeLessThanOrEqual(3);
    let carrying = false;
    for (const [kind, place, task, result, puzzle] of steps) {
      expect(place.length).toBeGreaterThan(8);
      expect(task.length).toBeGreaterThan(12);
      expect(result.length).toBeGreaterThan(24);
      expect(names.has(place)).toBe(false);
      names.add(place);
      if (kind === "recover") {
        expect(carrying).toBe(false);
        carrying = true;
      }
      if (kind === "deliver") {
        expect(carrying).toBe(true);
        carrying = false;
      }
      if (!puzzle) continue;
      puzzleCounts[puzzle.kind] = (puzzleCounts[puzzle.kind] ?? 0) + 1;
      if (puzzle.kind === "evidence") {
        expect(puzzle.items.filter((x) => x.relevant)).toHaveLength(2);
        expect(puzzle.items.length).toBeGreaterThan(2);
      }
      if (puzzle.kind === "radio") {
        expect(puzzle.frequency).toBeGreaterThanOrEqual(tuningMin);
        expect(puzzle.frequency).toBeLessThanOrEqual(tuningMax);
        expect(puzzle.reply?.options.length).toBeGreaterThanOrEqual(3);
        expect(puzzle.reply!.answer).toBeGreaterThanOrEqual(0);
        expect(puzzle.reply!.answer).toBeLessThan(puzzle.reply!.options.length);
      }
      if (puzzle.kind === "sequence") {
        expect(new Set(puzzle.order).size).toBe(puzzle.order.length);
        expect(puzzle.order.length).toBeGreaterThanOrEqual(3);
        for (const i of puzzle.order) {
          expect(i).toBeGreaterThanOrEqual(0);
          expect(i).toBeLessThan(puzzle.controls.length);
        }
      }
      if (puzzle.kind === "crossing") {
        const seen = new Set([puzzle.start]),
          queue = [puzzle.start];
        while (queue.length) {
          const a = queue.shift()!;
          for (let b = 0; b < puzzle.size * puzzle.size; b++)
            if (
              !seen.has(b) &&
              !puzzle.blocked.includes(b) &&
              reachStep(a, b, puzzle.size)
            ) {
              seen.add(b);
              queue.push(b);
            }
        }
        expect(seen.has(puzzle.finish), puzzle.title).toBe(true);
      }
    }
    expect(carrying).toBe(false);
  }
  expect(puzzleCounts).toEqual({
    evidence: 12,
    radio: 8,
    sequence: 6,
    crossing: 5,
  });
});
test("physical operation markers remain separated on generated main routes", () => {
  for (const seed of ["dawn", "winter", "river", "signal"]) {
    const route = planExpedition(seed, { x: 1, z: 2 });
    for (const [i, steps] of Object.entries(expandedOperations)) {
      const m = route[+i];
      expect(fieldSteps(m)).toBe(steps);
      const points = steps.map((_, j) => opPosition(m, j, () => true));
      points.forEach((point, j) => {
        expect(Math.hypot(point.x - m.x, point.z - m.z)).toBeGreaterThan(7);
        if (j)
          expect(
            Math.hypot(point.x - points[j - 1].x, point.z - points[j - 1].z),
          ).toBeGreaterThan(6);
      });
    }
  }
});
