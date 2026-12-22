import { weapons } from "../config/weapons";
import { dist } from "../engine/math";
import { collected } from "../engine/world";
import { sound } from "../systems/audio";
import { notify } from "../systems/hud";
import { world } from "../engine/state";
export function updateDrops(dt: number) {
  if (world.floor > 1) return;
  for (let i = world.drops.length - 1; i >= 0; i--) {
    let d = world.drops[i];
    d.life -= dt;

    if (d.life <= 0) {
      world.drops.splice(i, 1);
      continue;
    }

    if (dist(world.player, d) > 1.4) continue;

    if (d.type === "med") {
      world.player.meds++;
      notify("+1 АПТЕЧКА");
    } else if(d.type==="parts"){
      world.supplies.parts++;
      notify("+1 ЗАПАСНАЯ ДЕТАЛЬ");
    } else {
      weapons[1].reserve += 30;
      for (const w of weapons.slice(3)) w.reserve += 4;
      weapons[2].reserve += 8;

      notify("+30 ПАТРОНОВ · +8 ДРОБИ");
    }

    if (d.id) collected.add(d.id);

    sound(890, 0.1, 0.05, "sine");
    world.drops.splice(i, 1);
  }
}

// Погода и время
