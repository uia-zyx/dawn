import { expect, test } from "vitest";
import { terrainLight } from "../src/config/terrainLight";

test("daylight has usable reflected fill, without maxing the key and sky", () => {
  const noon = terrainLight(12, 1, 0);
  expect(noon.fill).toBeGreaterThan(0.45);
  expect(noon.fill + noon.direct * 0.75).toBeLessThan(1.09);
  expect(noon.sky[2]).toBeGreaterThan(noon.sky[0]);
  expect(noon.key[0] - noon.key[2]).toBeLessThan(0.12);
});

test("sunrise and sunset have warm key and haze rather than a global tint", () => {
  const noon = terrainLight(12, 1, 0);
  const sunset = terrainLight(18.2, 1, 0);
  const morning = terrainLight(8, 1, 0);
  expect(sunset.key[2]).toBeLessThan(morning.key[2]);
  expect(morning.key[2]).toBeLessThan(noon.key[2]);
  expect(sunset.sky[2]).toBeGreaterThan(noon.sky[2]);
  expect(sunset.fill).toBeGreaterThan(0.55);
  expect(sunset.haze).toBeGreaterThan(0.5);
  expect(terrainLight(18.2, 0.55, 1).haze).toBeLessThan(sunset.haze * 0.3);
});

test("night is cool and readable, without retaining direct sunlight", () => {
  const night = terrainLight(24, 1, 0);
  expect(night.night).toBe(1);
  expect(night.fill).toBeGreaterThan(0.3);
  expect(night.direct).toBeLessThan(0.18);
  expect(night.key[2]).toBeGreaterThan(night.key[0]);
  expect(night.exposure).toBeGreaterThan(terrainLight(12, 1, 0).exposure);
});
