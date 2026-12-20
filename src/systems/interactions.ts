import { world as w } from "../engine/state";
import { chunks } from "../engine/world";
import { damageObject } from "../engine/collision";
import { dist } from "../engine/math";
import { clearLine } from "./navigation";
import { notify } from "./hud";
import { balance } from "../config/balance";
import { killZombie } from "./infected";
import { sound } from "./audio";
import { toggleCar } from "./vehicles";
import type { Prop } from "../engine/types";
export function nearDoor() {
  if (w.player.car) return;
  for (const chunk of chunks.values())
    for (const o of chunk.objects)
      if (o.type === "door" && dist(o, w.player) < 2) return o;
}
export function interact() {
  const door = nearDoor();
  if (!door) return toggleCar();
  if (w.openDoors.has(door.id)) {
    if ([w.player, ...w.zombies, ...w.cars].some((p) => dist(p, door) < 1.4))
      return notify("Проход занят");
    w.openDoors.delete(door.id);
  } else w.openDoors.add(door.id);
  door.chunk.dirty = true;
  sound(140, 0.18);
}
export function melee() {
  const p = w.player;
  if (p.car || p.stamina < balance.meleeCost || w.shootCD > 0) return;
  p.stamina -= balance.meleeCost;
  w.shootCD = 0.42;
  sound(110, 0.14);
  const target = w.zombies
    .filter((z) => dist(z, p) < balance.meleeReach && clearLine(p, z))
    .sort((a, b) => dist(p, a) - dist(p, b))[0];
  if (target) {
    target.hp -= balance.meleeDamage;
    target.flash = 0.18;
    if (target.hp <= 0) killZombie(target);
    return;
  }
  let near: Prop | undefined;
  for (const c of chunks.values())
    for (const o of c.objects)
      if (
        dist(p, o) < balance.meleeReach &&
        (!near || dist(p, o) < dist(p, near))
      )
        near = o;
  if (near) damageObject(near, balance.meleeDamage);
}
