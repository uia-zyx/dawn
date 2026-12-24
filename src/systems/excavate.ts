import {refreshWaterDepth} from "../engine/water";
import { landscape } from "../engine/landscape";
import { world } from "../engine/state";
import { chunks } from "../engine/world";
import { cell, excavated } from "../engine/region";
import { damageObject, obstacleAt } from "../engine/collision";
import { burst } from "./particles";
import { notify } from "./hud";
export function excavate() {
  const p = world.player;
  if (p.car || p.stamina < 20) return;
  p.stamina -= 20;
  const x = p.x + Math.sin(p.angle) * 2,
    z = p.z + Math.cos(p.angle) * 2;
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++) {
      const a = x + i,
        b = z + j,
        k = cell(a, b);
      const obj = obstacleAt(a, b, 0.55);
      if (obj) damageObject(obj, 100);
      const chunk = chunks.get(Math.floor(a / 32) + "," + Math.floor(b / 32));
      if (chunk) {
        excavated.set(k, Math.min(3, (excavated.get(k) ?? 0) + 0.6));
        chunk.dirty = true;
        burst(a, 0.4, b, 0x926448, 4, 3);
      }
    }
  for (const c of chunks.values())
    if (Math.abs(c.x0 + 16 - x) < 19 && Math.abs(c.z0 + 16 - z) < 19){
      landscape(c);
      refreshWaterDepth(c);
    }
  notify("Грунт разрушен");
}
