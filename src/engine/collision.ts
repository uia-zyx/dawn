import { notify } from "../systems/hud";
import type { Prop, Point } from "../engine/types";
import { CHUNK, chunks, destroyed } from "../engine/world";
import { burst } from "../systems/particles";
import { sound } from "../systems/audio";
import { world } from "../engine/state";
export function obstacleAt(x: number, z: number, radius = 0.4) {
  let minX = Math.floor((x - radius - 1.2) / CHUNK);
  let maxX = Math.floor((x + radius + 1.2) / CHUNK);

  let minZ = Math.floor((z - radius - 1.2) / CHUNK);
  let maxZ = Math.floor((z + radius + 1.2) / CHUNK);

  for (let cx = minX; cx <= maxX; cx++) {
    for (let cz = minZ; cz <= maxZ; cz++) {
      let chunk = chunks.get(cx + "," + cz);

      if (!chunk) continue;

      for (const o of chunk.objects) {
        if (o.hp <= 0 || world.openDoors.has(o.id)) continue;

        const dx = Math.max(Math.abs(x - o.x) - o.w / 2, 0);

        const dz = Math.max(Math.abs(z - o.z) - o.d / 2, 0);

        if (dx * dx + dz * dz < radius * radius) return o;
      }
    }
  }

  return null;
}

export function moveEntity(
  entity: Point & { angle?: number },
  dx: number,
  dz: number,
  radius: number,
) {
  let hit = null;

  let wall = obstacleAt(entity.x + dx, entity.z, radius);

  if (!wall) entity.x += dx;
  else hit = wall;

  wall = obstacleAt(entity.x, entity.z + dz, radius);

  if (!wall) entity.z += dz;
  else hit = wall;

  return hit;
}

export function damageObject(o: Prop, amount: number) {
  if (!o || o.hp <= 0) return;

  o.hp -= amount;
  o.chunk.dirty = true;

  burst(o.x, 0.9, o.z, o.color, 3, 2);

  if (o.hp > 0) return;

  destroyed.add(o.id);
  world.openDoors.delete(o.id);
  if (["tree", "pine", "fence"].includes(o.type)) {
    world.supplies.wood++;
    notify("+1 дерево");
  }
  if (o.type === "crate") {
    const s = world.supplies;
    s.parts++;
    s.bandages++;
    s.water++;
    s.food++;
    if (Math.random() < 0.5) s.fuel++;
    notify("Запасы в рюкзаке · I");
  }

  let index = o.chunk.objects.indexOf(o);

  if (index !== -1) o.chunk.objects.splice(index, 1);

  burst(o.x, 1, o.z, o.color, 18, 5);

  sound(85, 0.14, 0.07);

  if (o.type === "crate" && Math.random() < 0.78) {
    world.drops.push({
      x: o.x,
      z: o.z,
      type: Math.random() > 0.35 ? "ammo" : "med",
      life: 65,
    });
  }
}

// Частицы
