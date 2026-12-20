import { describe, it, expect } from "vitest";
import { seeded } from "../src/engine/math";
import { world } from "../src/engine/state";
import { bank, swimming, center } from "../src/engine/river";
import { schema } from "../src/config/save";
import { remap, resolveKey } from "../src/config/controls";
import { route } from "../src/config/route";
describe("world", () => {
  it("generates stable independent streams", () => {
    const sample = () => {
      const rng = seeded(-2, 3);
      return Array.from({ length: 10 }, () => rng());
    };
    const a = sample();
    expect(sample()).toEqual(a);
    world.seed = "winter";
    expect(sample()).not.toEqual(a);
  });
  it("keeps bridges, banks and water distinct across signed coordinates", () => {
    for (const x of [-124, -60, 4, 68]) {
      expect(swimming({ x, z: center(x) - 64 })).toBe(false);
      expect(swimming({ x: x + 10, z: center(x + 10) - 64 })).toBe(true);
      expect(bank({ x: x + 10, z: center(x + 10) - 58 })).toBe(true);
    }
  });
  it("has a dry approach for each radio", () => {
    expect(route.length).toBe(14);
    expect(route.filter(swimming)).toEqual([]);
  });
  it("rejects invalid snapshots", () =>
    expect(schema.safeParse({ player: null }).success).toBe(false));
  it("swaps conflicting key assignments", () => {
    remap("KeyW", "KeyS");
    expect(resolveKey("KeyS")).toBe("KeyW");
    expect(resolveKey("KeyW")).toBe("KeyS");
  });
});
