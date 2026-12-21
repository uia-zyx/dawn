import { expect, test } from "vitest";
import { openingCrash, subtitleSpeaker } from "../src/config/filmBlocking";
import { sequence } from "../src/config/film";

test("the approach shows the van and pedestrian moving toward one crossing, then cuts", () => {
  const opening = openingCrash(0, false);
  const approach = openingCrash(.75, false);
  const end = openingCrash(.9, false);
  expect(opening.pedestrianZ).toBeGreaterThan(4);
  expect(opening.vanX).toBeLessThan(-10);
  expect(approach.pedestrianZ).toBeLessThan(2);
  expect(approach.vanX).toBeGreaterThan(-5);
  expect(approach.horn).toBe(true);
  expect(approach.blackout).toBe(false);
  expect(end.blackout).toBe(true);
  expect(openingCrash(0, true)).toEqual(openingCrash(1, true));
  expect(openingCrash(1, true).blackout).toBe(false);
});

test("shot chronology and identifiable dialogue make the two-month jump explicit", () => {
  const shots = sequence(30, [], "");
  expect(shots.map(([set]) => set)).toEqual(["crash", "ward", "receiver"]);
  expect(shots[0][2]).toContain("из офиса домой");
  expect(shots[1][1]).toContain("ДВА МЕСЯЦА СПУСТЯ");
  expect(subtitleSpeaker(shots[1][2])).toMatchObject({
    speaker: "Нина",
    text: expect.stringContaining("город эвакуировали"),
  });
  expect(subtitleSpeaker(shots[2][2])).toMatchObject({
    speaker: "Дежурный лагеря",
    text: expect.stringContaining("заражённые"),
  });
  expect(subtitleSpeaker(sequence(20, [], "")[0][2]).speaker).toBe("Гриша");
});
