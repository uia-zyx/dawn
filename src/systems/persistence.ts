import { world } from "../engine/state";
import type { Zombie } from "../engine/types";
import { dist } from "../engine/math";
const idle = new Map<string, Zombie[]>();
function store(z: Zombie) {
  const k = Math.floor(z.x / 32) + "," + Math.floor(z.z / 32);
  if (!idle.has(k)) idle.set(k, []);
  z.path = undefined;
  z.repath = 0;
  idle.get(k)!.push(z);
}
export function restoreHorde(list: Zombie[]) {
  idle.clear();
  for (const z of list) store(z);
}
export function resting() {
  return [...idle.values()].flat();
}
export function streamHorde() {
  const p = world.player;
  world.zombies = world.zombies.filter((z) => {
    if (z.hp <= 0 && z.fallenAt === undefined) return false;
    if (dist(p, z) < 45) return true;
    store(z);
    return false;
  });
  const a = Math.floor(p.x / 32),
    b = Math.floor(p.z / 32);
  for (let i = a - 2; i <= a + 2; i++)
    for (let j = b - 2; j <= b + 2; j++) {
      const k = i + "," + j,
        group = idle.get(k);
      if (!group) continue;
      const rest = group.filter((z) => {
        if (dist(z, p) > 31) return true;
        world.zombies.push(z);
        return false;
      });
      if (rest.length) idle.set(k, rest);
      else idle.delete(k);
    }
}
