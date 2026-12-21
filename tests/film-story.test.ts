import { expect, test } from "vitest";
import { sequence } from "../src/config/film";
test("opening frames the player's objective and archive dialogue reacts to earlier choices", () => {
  expect(sequence(0, [], "").at(-1)?.[2]).toContain("87,6");
  const helped = Array<boolean>(8).fill(false);
  helped[7] = true;
  expect(sequence(8, helped, "").at(-1)?.[2]).toContain("Тимур");
  expect(sequence(8, [], "").at(-1)?.[2]).toContain("Дежурный");
});
