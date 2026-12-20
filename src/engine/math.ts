import type { Point } from "../engine/types";
import { world } from "../engine/state";
import seedrandom from "seedrandom";
export const rand = (a: number, b: number) => a + Math.random() * (b - a);
export const clamp = (n: number, a: number, b: number) =>
  Math.max(a, Math.min(b, n));
export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);

export function seeded(x: number, z: number) {
  return seedrandom(world.seed + ":" + x + "," + z);
}
