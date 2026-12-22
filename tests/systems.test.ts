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
  },15000);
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

import { terrain, shore, heights, elevation, cell } from "../src/engine/region";
it("reconstructs the same district regardless of the travel path", () => {
  const edge = { x: 14847, z: -3584 };
  const sample = () =>
    Array.from({ length: 65 }, (_, i) =>
      terrain(edge.x + i - 32, edge.z + i - 32),
    );
  generate("return-trip");
  expandAround(edge);
  const local = sample();
  expandAround({ x: edge.x + 700, z: edge.z + 700 });
  expandAround({ x: edge.x - 700, z: edge.z - 700 });
  expect(sample()).toEqual(local);
  generate("return-trip");
  expandAround({ x: edge.x - 700, z: edge.z - 700 });
  expandAround(edge);
  expect(sample()).toEqual(local);
});
it("places the bus on land and repeats the campaign for each seed", () => {
  for (const seed of ["dawn", "winter", "121212", "мост"]) {
    generate(seed);
    const targets = route.map((p) => [p.x, p.z]);
    expect(shore(route[0].x, route[0].z + 11)).toBeGreaterThan(0);
    expect(sites.some((s) => s.floors >= 7)).toBe(true);
    expect(
      sites.find((s) => s.x === route[1].x && s.z === route[1].z)?.kind,
    ).toBe(4);
    for (const kind of [0, 12, 13])
      expect(sites.some((s) => s.kind === kind)).toBe(true);
    generate(seed);
    expect(route.map((p) => [p.x, p.z])).toEqual(targets);
  }
});
it("interpolates heights across a chunk boundary", () => {
  heights.set(cell(31, 0), 2);
  heights.set(cell(32, 0), 4);
  expect(elevation(31.5, 0)).toBe(3);
  heights.clear();
});

import { sequence } from "../src/config/film";
import { endings } from "../src/config/route";
it("branches at the station and resolves each final transmission", () => {
  expect(sequence(4, [true, true, true, true], "")).not.toEqual(
    sequence(4, [false, false, false, false], ""),
  );
  expect(Object.keys(endings)).toHaveLength(6);
  for (const [name, text] of Object.entries(endings)) {
    const film = sequence(14, [], name);
    expect(
      film.some(([, title, caption]) => title === name && caption === text),
    ).toBe(true);
    expect(film.at(-1)?.[2]).toContain("Спасибо");
  }
});
