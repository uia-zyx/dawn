import { expect, test } from "vitest";
import { habitat, isMountain, localPrecipitation } from "../src/engine/biomes";

const ground = { edge: 16, road: 12, h: 0, wet: false, forest: .2, patch: 0 };

test("the winter belt cannot cover lowlands or hills with snow", () => {
  for (const h of [0, 1.31, 3, 5, 7.99]) {
    expect(isMountain(h, 1)).toBe(false);
    expect(habitat({ ...ground, h, cold: 1 })).not.toBe("snow");
  }
  expect(habitat({ ...ground, h: 8.5, cold: .95 })).toBe("snow");
  expect(habitat({ ...ground, h: 11 })).toBe("snow");
  expect(habitat({ ...ground, h: 11, road: 2 })).not.toBe("snow");
});

test("snow fronts are rain on the plains even when temperatures dip below zero", () => {
  for (const front of [0, 1, 2, 3, 4]) {
    expect(localPrecipitation(front, false, -20, false)).not.toBe(2);
  }
  expect(localPrecipitation(2, false, -20, false)).toBe(1);
  expect(localPrecipitation(2, true, 4, false)).toBe(2);
  expect(localPrecipitation(1, true, -2, false)).toBe(2);
  expect(localPrecipitation(1, true, 4, false)).toBe(1);
  expect(localPrecipitation(0, false, 4, true)).toBe(3);
});
