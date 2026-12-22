import { expect, test } from "vitest";
import { cloudLighting, cloudOpacity } from "../src/config/cloudCover";

test("the cloud mask tiles without seams and provides clear and shaded patches", () => {
  const values = [];
  for (let z = 0; z < 40; z++)
    for (let x = 0; x < 40; x++) {
      const u = x / 40,
        v = z / 40;
      const opacity = cloudOpacity(u, v);
      values.push(opacity);
      expect(opacity).toBeCloseTo(cloudOpacity(u + 1, v - 1), 9);
    }
  expect(Math.min(...values)).toBeLessThan(0.06);
  expect(Math.max(...values)).toBeGreaterThan(0.92);
});

test("cloud shadows drift in sunlight, freeze for reduced motion and fade in diffuse light", () => {
  const clear = (t: number, reduced = false) =>
    cloudLighting(t, 1, 0, 0, 0, 0, true, reduced);
  expect(clear(0).x).not.toEqual(clear(12).x);
  expect(clear(0).z).not.toEqual(clear(12).z);
  expect(clear(0, true)).toEqual(clear(200, true));
  expect(cloudLighting(0, 0, 0, 0, 0, 0, true, false).strength).toBe(0);
  expect(cloudLighting(0, 1, 0, 0, 0, 1, true, false).strength).toBe(0);
  expect(cloudLighting(0, 1, 0, 0, 0, 0, false, false).strength).toBe(0);
  expect(cloudLighting(0, 1, 1, 1, 0, 0, true, false).strength).toBeLessThan(
    clear(0).strength * 0.25,
  );
});
