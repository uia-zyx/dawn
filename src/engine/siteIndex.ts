import type { Point } from "./types";
export type Footprint = Point & { radius: number };

// Buckets preserve insertion order and store the whole building footprint,
// so this returns the same first matching building as a linear scan.
export function makeSiteIndex<T extends Footprint>(size: number) {
  const grid = new Map<string, T[]>();
  const coord = (n: number) => Math.floor(n / size);
  const key = (x: number, z: number) => x + "," + z;
  let maxRadius = 0;
  return {
    clear() { grid.clear(); maxRadius = 0; },
    add(s: T) {
      maxRadius = Math.max(maxRadius, s.radius);
      for (let x = coord(s.x - s.radius); x <= coord(s.x + s.radius); x++)
        for (let z = coord(s.z - s.radius); z <= coord(s.z + s.radius); z++) {
          const k = key(x, z), list = grid.get(k);
          if (list) list.push(s);
          else grid.set(k, [s]);
        }
    },
    remove(s: T) {
      for (let x = coord(s.x - s.radius); x <= coord(s.x + s.radius); x++)
        for (let z = coord(s.z - s.radius); z <= coord(s.z + s.radius); z++) {
          const k = key(x, z), list = grid.get(k);
          if (!list) continue;
          const idx = list.indexOf(s);
          if (idx >= 0) list.splice(idx, 1);
          if (!list.length) grid.delete(k);
        }
    },
    candidates(p: Point) { return grid.get(key(coord(p.x), coord(p.z))) ?? []; },
    find(p: Point, margin = 0) {
      const list = grid.get(key(coord(p.x), coord(p.z))) ?? [];
      return list.find((s) => Math.max(Math.abs(p.x - s.x), Math.abs(p.z - s.z)) <= s.radius + margin);
    },
    get cells() { return grid.size; },
    get maxRadius() { return maxRadius; },
  };
}
