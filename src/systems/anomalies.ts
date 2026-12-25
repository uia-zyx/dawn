import {announcePickup} from "./lootFeedback";
import {setSkyFogColor} from "../engine/skyState";
import { zones } from "../config/anomalies";
import { world as w } from "../engine/state";
import { dist } from "../engine/math";
import { dynamic, scene } from "../engine/render";
import { sound } from "./audio";
import { notify } from "./hud";
export function updateZone() {
  const night = w.dayTime < 6 || w.dayTime > 20;
  const id = zones.findIndex(
    (zone, i) => (i !== 6 || night) && dist(w.player, zone) < 11,
  );
  if (id !== w.zone) {
    w.zone = id;
    if (id >= 0) {
      const zone = zones[id];
      if (!w.seen.includes(id)) w.seen.push(id);
      sound(160, 0.35);
      notify(zone.name);
      if (id === 0)
        setTimeout(() => {
          if (w.zone === 0) {
            sound(130, 0.4);
            notify("Анна … к мосту … к мосту …");
          }
        }, 1600);
    }
  }
  if (id === 2) scene.fogDensity = 0.041;
  if (id === 5) {
    scene.fogColor.set(...setSkyFogColor(1,0.17,0.1));
    scene.fogDensity = 0.02;
    for (const z of w.zombies)
      if (dist(z, w.player) > 8) {
        z.last = zones[id];
        z.memory = 2;
      }
  }
  if (id === 6 && !w.cache && dist(w.player, zones[id]) < 2) {
    w.cache = true;
    w.player.meds += 3;
    w.supplies.fuel += 2;
    announcePickup([{id:"med",count:3},{id:"fuel",count:2}]);
    notify("Тайник · 3 аптечки и 2 канистры");
  }
}
export function drawZones() {
  for (const [id, z] of zones.entries()) {
    if (
      dist(w.player, z) > 32 ||
      (id === 6 && w.dayTime >= 6 && w.dayTime <= 20)
    )
      continue;
    for (let i = 0; i < 80; i++) {
      const a = i * 2.4 + w.elapsed * 0.25,
        r = 2 + (i % 11) * 0.8;
      dynamic.box(
        z.x + Math.sin(a) * r,
        0.24 + ((w.elapsed + i * 0.55) % 2),
        z.z + Math.cos(a) * r,
        0.11,
        0.08 + (i % 4) * 0.11,
        0.11,
        z.color,
      );
    }
  }
}
