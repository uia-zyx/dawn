import type {PickupItem} from "../config/inventoryItems";
import {announcePickup} from "./lootFeedback";
import { weapons } from "../config/weapons";
import { dist } from "../engine/math";
import { collected } from "../engine/world";
import { sound } from "../systems/audio";
import { notify } from "../systems/hud";
import { world } from "../engine/state";
export function updateDrops(dt: number) {
  if (world.floor > 1) return;
  const picked:PickupItem[]=[];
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
      picked.push({id:"med",count:1});
    } else if(d.type==="parts"){
      world.supplies.parts++;
      notify("+1 ЗАПАСНАЯ ДЕТАЛЬ");
      picked.push({id:"parts",count:1});
    } else {
      weapons[1].reserve += 30;
      for (const w of weapons.slice(3)) w.reserve += 4;
      weapons[2].reserve += 8;

      notify("+30 ПАТРОНОВ · +8 ДРОБИ");
      picked.push({id:"ammo",count:30},{id:"shotgunAmmo",count:8},{id:"rifleAmmo",count:4},{id:"arrows",count:4},{id:"bolts",count:4});
    }

    if (d.id) collected.add(d.id);

    sound(890, 0.1, 0.05, "sine");
    world.drops.splice(i, 1);
  }
  // One event for the whole fixed-step pickup batch: UI never sees a partial stack.
  announcePickup(picked);
}

// Погода и время
