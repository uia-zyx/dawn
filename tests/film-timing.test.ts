import { expect, test } from "vitest";
import { subtitleDuration } from "../src/config/filmTiming";
test("brief subtitles stay visible, and dense dialogue is given longer", () => {
  expect(subtitleDuration("Свет.")).toBe(6);
  expect(subtitleDuration("Голос ".repeat(18))).toBeGreaterThan(9);
  expect(subtitleDuration("Голос ".repeat(200))).toBe(13);
});

import {cinematicDuration} from "../src/config/filmTiming";
test("authored scenes reserve time for gestures and no longer truncate long captions",()=>{
  expect(cinematicDuration("ward","Нина: Просыпайся.")).toBe(15);
  expect(cinematicDuration("crash","Удар.")).toBe(11);
  expect(cinematicDuration("receiver","Дежурный.")).toBe(10);
  expect(cinematicDuration("lab","Длинная реплика ".repeat(20))).toBeGreaterThan(22);
});
