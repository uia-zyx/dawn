import { expect, test } from "vitest";
import {
  finalChallenge,
  legacyChallenge,
  reachStep,
  remoteChallenge,
  signalStrength,
  tuningMax,
  tuningMin,
  type FieldPuzzle,
} from "../src/config/fieldChallenges";
import { planExpedition } from "../src/config/expedition";
import { route } from "../src/config/route";

function check(p: FieldPuzzle) {
  switch (p.kind) {
    case "radio":
      expect(p.frequency).toBeGreaterThan(tuningMin);
      expect(p.frequency).toBeLessThan(tuningMax);
      expect(p.clue).toContain("МГц");
      expect(signalStrength(p.frequency, p.frequency)).toBe(100);
      expect(signalStrength(p.frequency - 23, p.frequency)).toBeLessThan(70);
      if (p.reply) expect(p.reply.options[p.reply.answer]).toBeTruthy();
      break;
    case "sequence":
      expect(new Set(p.controls).size).toBe(p.controls.length);
      expect(p.order).toHaveLength(4);
      expect(new Set(p.order).size).toBe(p.order.length);
      expect(p.order.every((i) => i >= 0 && i < p.controls.length)).toBe(true);
      break;
    case "evidence":
      expect(p.items).toHaveLength(4);
      expect(p.items.filter((i) => i.relevant)).toHaveLength(2);
      break;
    case "crossing": {
      const q = [p.start],
        visited = new Set(q);
      for (const here of q)
        for (let next = 0; next < p.size * p.size; next++) {
          if (
            reachStep(here, next, p.size) &&
            !p.blocked.includes(next) &&
            !visited.has(next)
          ) {
            visited.add(next);
            q.push(next);
          }
        }
      expect(visited.has(p.finish)).toBe(true);
      break;
    }
  }
}

test("all 13 legacy contacts, 72 expedition posts and the final desk have solvable challenges", () => {
  for (const seed of ["dawn", "winter", "volna", "2026", "Рассвет"]) {
    const base = route
      .slice(0, -1)
      .map((g, n) => legacyChallenge(n, g.title, seed));
    const road = planExpedition(seed, { x: 20, z: 20 }).map((m) =>
      remoteChallenge(m.index, m.task, m.title, m.place, m.scene, seed),
    );
    expect(base).toHaveLength(13);
    expect(road).toHaveLength(72);
    expect(new Set(road.map((x) => x.kind)).size).toBe(4);
    for (const p of [...base, ...road, finalChallenge(seed)]) check(p);
  }
});
test("the correct radio station has an unambiguous peak and is replayable by seed", () => {
  const a = legacyChallenge(3, "Станция", "dawn");
  expect(a).toEqual(legacyChallenge(3, "Станция", "dawn"));
  expect(a).not.toEqual(legacyChallenge(3, "Станция", "winter"));
  for (let n = 824; n <= 1060; n++)
    if (n !== 876) expect(signalStrength(n, 876)).toBeLessThan(100);
  expect(reachStep(4, 5, 5)).toBe(false);
});
