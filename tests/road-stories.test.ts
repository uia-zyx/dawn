import { expect, test } from "vitest";
import { planExpedition } from "../src/config/expedition";
import {
  roadStories,
  roadStoryFor,
  roadStoryKey,
  roadStoryOutcome,
  roadStoryStop,
} from "../src/config/roadStories";

test("each chapter has two optional stable encounters outside the required post", () => {
  const journey = planExpedition("dawn", { x: 1, z: 2 });
  expect(new Set(roadStories.map((s) => s.id)).size).toBe(6);
  for (const chapter of [0, 1, 2])
    expect(
      roadStories.filter((s) => journey[s.post].chapter === chapter),
    ).toHaveLength(2);
  for (const s of roadStories) {
    expect(roadStoryFor(s.post)).toBe(s);
    const m = journey[s.post];
    const p = roadStoryStop(m, () => true);
    expect(roadStoryStop(m, () => true)).toEqual(p);
    expect(Math.hypot(p.x - m.x, p.z - m.z)).toBeGreaterThan(8);
    expect(s.branches.some((b) => !b.cost)).toBe(true);
    if (s.echo)
      expect(
        roadStories.find((earlier) => earlier.id === s.echo)?.post,
      ).toBeLessThan(s.post);
  }
});
test("the side marker honors inaccessible points, while progress uses isolated save keys", () => {
  const m = {
    x: 1,
    z: 2,
    trail: [
      { x: 1, z: 1 },
      { x: 1, z: 2 },
    ],
  };
  const p = roadStoryStop(m, (x) => x < 0);
  expect(p.x).toBeLessThan(0);
  const keys = new Set([
    roadStoryKey("four-mugs", "lead"),
    roadStoryKey("four-mugs", "ready"),
  ]);
  const has = (id: string) => keys.has(id);
  expect(roadStoryOutcome("four-mugs", has)).toBeUndefined();
  keys.add(roadStoryKey("four-mugs", "b"));
  expect(roadStoryOutcome("four-mugs", has)).toBe(1);
  expect(roadStoryOutcome("quiet-window", has)).toBeUndefined();
});
