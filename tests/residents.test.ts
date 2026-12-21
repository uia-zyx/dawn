import { describe, expect, it } from "vitest";
import {
  acceptsEscort,
  dangerResponse,
  escortIsActive,
  residentRole,
  retreatCandidates,
} from "../src/config/residents";

describe("local residents", () => {
  it("only guides offer voluntary help and the offer is bounded", () => {
    expect(acceptsEscort(residentRole(0), 100, false)).toBe(true);
    expect(acceptsEscort(residentRole(7), 100, false)).toBe(true);
    expect(acceptsEscort(residentRole(6), 100, false)).toBe(false);
    expect(acceptsEscort(residentRole(5), 100, false)).toBe(false);
    expect(acceptsEscort(residentRole(7), 21, false)).toBe(false);
    expect(acceptsEscort(residentRole(7), 100, true)).toBe(false);
    const guard = { x: 0, z: 0 },
      escort = { anchor: guard, until: 150 };
    expect(escortIsActive(undefined, 1, guard, guard)).toBe(false);
    expect(escortIsActive(escort, 149, { x: 10, z: 1 }, { x: 40, z: 2 })).toBe(
      true,
    );
    expect(escortIsActive(escort, 150, guard, guard)).toBe(false);
    expect(escortIsActive(escort, 15, guard, { x: 60, z: 0 })).toBe(false);
  });
  it("patients and citizens flee, strong guards hold, weak guards retreat", () => {
    expect(
      residentRole(99, false, false, {
        name: "Пациент Аркадий",
        patient: true,
      }),
    ).toBe("patient");
    expect(residentRole(99, false, false, { name: "Дежурный Степан" })).toBe(
      "guard",
    );
    expect(dangerResponse("civilian", 100, 5, 1)).toBe("flee");
    expect(dangerResponse("patient", 100, 5, 1)).toBe("flee");
    expect(dangerResponse("guard", 100, 5, 1)).toBe("defend");
    expect(dangerResponse("guard", 20, 5, 1)).toBe("flee");
    expect(dangerResponse("guard", 100, 2, 2)).toBe("flee");
  });
  it("a retreat heads away from danger and does not leave the home neighborhood", () => {
    const anchor = { x: 3, z: -5 },
      enemy = { x: 5, z: -5 };
    const options = retreatCandidates(anchor, enemy, anchor, 7);
    expect(options.length).toBeGreaterThan(1);
    expect(options[0].x).toBeLessThan(anchor.x);
    expect(
      options.every((p) => Math.hypot(anchor.x - p.x, anchor.z - p.z) < 26),
    ).toBe(true);
    expect(retreatCandidates({ x: 200, z: 200 }, enemy, anchor, 7)).toEqual([]);
  });
});
