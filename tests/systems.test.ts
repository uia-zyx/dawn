import { describe, it, expect } from "vitest";
import { seeded } from "../src/engine/math";
import { world } from "../src/engine/state";
import { generate, sites, roads } from "../src/engine/region";
import { swimming } from "../src/engine/river";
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
  it("connects generated towns and reproduces campaign locations", () => {
    generate("dawn");
    const original = JSON.stringify(sites);
    expect(sites.length).toBeGreaterThan(100);
    expect(roads.length).toBeGreaterThan(100);
    generate("winter");
    expect(JSON.stringify(sites)).not.toBe(original);
    generate("dawn");
    expect(JSON.stringify(sites)).toBe(original);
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

import { expandAround } from "../src/engine/region";
import { streamHorde, resting, restoreHorde } from "../src/systems/persistence";
it("streams settlements kilometres from spawn and does not duplicate them", () => {
  generate("hills");
  const start = sites.length;
  expandAround({ x: 30000, z: -9000 });
  const count = sites.length;
  expect(count).toBeGreaterThan(start);
  expandAround({ x: 30000, z: -9000 });
  expect(sites.length).toBe(count);
});
it("preserves wounded infected through unloading and restoring a region", () => {
  world.zombies = [
    {
      x: 500,
      z: 3,
      angle: 0,
      hp: 19,
      step: 2,
      type: "runner",
      flash: 0,
      speed: 3,
      radius: 0.4,
      attack: 0,
      kx: 0,
      kz: 0,
      dead: false,
    },
  ];
  streamHorde();
  expect(world.zombies).toHaveLength(0);
  restoreHorde(structuredClone(resting()));
  world.player.x = 501;
  streamHorde();
  expect(world.zombies[0]).toMatchObject({ hp: 19, type: "runner", x: 500 });
  expect(resting()).toHaveLength(0);
});
