import { expect, test } from "vitest";
import { blendRainFilm, rainVisualProfile } from "../src/config/rainSurface";

test("the optical rain film accumulates, fades slowly, and survives frame subdivision", () => {
  const film = blendRainFilm(0, 1, 13);
  expect(film).toBeGreaterThan(0.61);
  const slowly = blendRainFilm(film, 0, 13);
  expect(slowly).toBeGreaterThan(0.52);
  expect(blendRainFilm(blendRainFilm(0, 1, 5), 1, 8)).toBeCloseTo(film);
  expect(blendRainFilm(film, 0, 360)).toBeLessThan(0.01);
});
test("storm streaks get wider coverage and gusts without raising the mesh budget", () => {
  const dry = rainVisualProfile(0, 0, false, false);
  const rain = rainVisualProfile(1, 0, false, false);
  const storm = rainVisualProfile(1, 1, false, false);
  const reduced = rainVisualProfile(1, 1, true, true);
  expect(dry.active).toBe(false);
  expect(rain.active).toBe(true);
  expect(storm.count).toBe(rain.count);
  expect(storm.wind).toBeGreaterThan(rain.wind);
  expect(storm.coverage).toBeGreaterThan(rain.coverage);
  expect(reduced.coverage).toBeLessThan(storm.coverage);
  expect(reduced.speed).toBeLessThan(storm.speed);
  expect(reduced.count).toBeLessThan(storm.count);
});
