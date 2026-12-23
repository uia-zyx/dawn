import { pressureLocalLimit } from "../config/pressure";
import { world } from "../engine/state";
import type { Zombie } from "../engine/types";
import { dist } from "../engine/math";
import {EntityArchive} from "../engine/entityArchive";
export const parkedHorde=new EntityArchive<Zombie>();
function store(z: Zombie) {
  z.path = undefined;
  z.repath = 0;
  parkedHorde.archive(z);
}
export function restoreHorde(list: Zombie[]) {
  parkedHorde.clear();
  for (const z of list) store(z);
}
export function resting() {
  return [...parkedHorde.values()];
}
export function streamHorde(limit=pressureLocalLimit) {
  const p = world.player;
  world.zombies = world.zombies.filter((z) => {
    if (z.hp <= 0 && z.fallenAt === undefined) return false;
    if (dist(p, z) < 45) return true;
    store(z);
    return false;
  });
  let active=world.zombies.reduce((n,z)=>n+Number(z.hp>0),0);
  // Respect the density budget while taking entities from nearby cells;
  // unselected bodies stay in their archive bucket without dirty rewrites.
  const wake=parkedHorde.takeNear(p,31,true,z=>{
    if(z.hp>0&&active>=limit)return false;
    if(z.hp>0)active++;
    return true;
  });
  world.zombies.push(...wake);
}
