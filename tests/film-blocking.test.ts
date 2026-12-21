import { expect, test } from "vitest";
import {
  crashBeats,
  openingCrash,
  subtitleSpeaker,
} from "../src/config/filmBlocking";
import { sequence } from "../src/config/film";

test("the crossing establishes the danger, brakes, hides contact and reveals a stopped van", () => {
  const opening = openingCrash(0, false);
  const horn = openingCrash(crashBeats.horn, false);
  const brake = openingCrash(crashBeats.braking, false);
  const contact = openingCrash(crashBeats.contact, false);
  const aftermath = openingCrash(crashBeats.reveal, false);
  const end = openingCrash(1, false);
  expect(opening.pedestrianZ).toBeGreaterThan(4);
  expect(opening.vanX).toBeLessThan(-10);
  expect(horn).toMatchObject({ horn: true, braking: false, blackout: false });
  expect(brake).toMatchObject({
    braking: true,
    brakeLights: true,
    blackout: false,
  });
  expect(contact).toMatchObject({
    contact: true,
    blackout: true,
    aftermath: false,
  });
  expect(aftermath).toMatchObject({
    blackout: false,
    aftermath: true,
    hazardOn: true,
  });
  expect(end.vanX).toBeCloseTo(openingCrash(crashBeats.stopped, false).vanX);
  expect(end.vanYaw).toBeLessThan(-0.5);
  // Nose reaches the marked crossing as the cut lands, without visible impact.
  expect(
    Math.abs(contact.vanX + 2.53 * Math.cos(contact.vanYaw) - 0.15),
  ).toBeLessThan(0.35);
  expect(openingCrash(0, true)).toEqual(openingCrash(1, true));
  expect(openingCrash(1, true)).toMatchObject({
    blackout: false,
    horn: false,
    contact: false,
  });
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
