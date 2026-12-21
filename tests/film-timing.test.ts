import { expect, test } from "vitest";
import { subtitleDuration } from "../src/config/filmTiming";
test("brief subtitles stay visible, and dense dialogue is given longer", () => {
  expect(subtitleDuration("Свет.")).toBe(6);
  expect(subtitleDuration("Голос ".repeat(18))).toBeGreaterThan(9);
  expect(subtitleDuration("Голос ".repeat(200))).toBe(13);
});
