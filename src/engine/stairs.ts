import {cursorWalking} from "../systems/walkControls";
import { world as w } from "./state";
import { atBuilding, ruinKey } from "./region";
import { destroyed, chunks } from "./world";
import { notify } from "../systems/hud";
import { sound } from "../systems/audio";
import { keyLabel } from "../config/controls";
import { stairLane } from "./stairPlan";

import { storey, playerHeight } from "./state";
export { storey, playerHeight };
export const lane = stairLane;
export const progress = (lower: number, z: number) =>
  lower % 2 ? 1 - z / 4 : z / 4;

export function stairHint() {
  const s = atBuilding(w.player);
  if (!s || s.floors === 1 || w.player.car || destroyed.has(ruinKey(s)))
    return "";
  const x = w.player.x - s.x,
    z = w.player.z - s.z;
  if (z < -1.6 || z > 5.5 || x < -4.5 || x > -0.3) return "";
  if (w.lift && cursorWalking()) return "ЛЕСТНИЦА · НАПРАВЬТЕ КУРСОР ВДОЛЬ ПРОЛЁТА";
  if (w.lift) return "ЛЕСТНИЦА · " + keyLabel("KeyW") + " / " + keyLabel("KeyS");
  for (const lower of [w.floor, w.floor - 1]) {
    if (lower < 1 || lower >= s.floors || Math.abs(x - lane(lower)) > 0.84)
      continue;
    const up = lower === w.floor;
    if(cursorWalking())return "ЛЕСТНИЦА · КУРСОР "+(((lower%2===1)===up)?"↑":"↓")+" · "+keyLabel("KeyW")+(up?" ВВЕРХ":" ВНИЗ");
    return (
      "ЛЕСТНИЦА · " +
      keyLabel((lower % 2 === 1) === up ? "KeyW" : "KeyS") +
      (up ? " ↑ ВВЕРХ" : " ↓ ВНИЗ")
    );
  }
  return "";
}

// Flights alternate sides. Only a landing can change the active floor.
export function walkStairs(dx: number, dz: number) {
  const p = w.player,
    s = atBuilding(p);
  if (!s || s.floors === 1 || destroyed.has(ruinKey(s))) return false;
  for (const lower of [w.floor, w.floor - 1]) {
    if (lower < 1 || lower >= s.floors) continue;
    const x = s.x + lane(lower),
      z = p.z - s.z;
    const inLane = Math.abs(p.x - x) < 0.72 && z > 0 && z < 4;
    const entering = Math.abs(p.x + dx - x) < 0.72 && z + dz > 0 && z + dz < 4;
    if (!inLane && !entering) continue;
    if (!inLane) {
      if (
        (z > 0 && z < 4) ||
        Math.abs(progress(lower, z) + lower - w.floor) > 0.15
      )
        return true;
    }
    const next = Math.max(0, Math.min(4, z + dz * 0.58));
    p.x = x + Math.max(-0.64, Math.min(0.64, p.x + dx - x));
    p.z = s.z + next;
    const height = lower + progress(lower, next);
    w.lift = (height - w.floor) * storey;
    if (next === 0 || next === 4) {
      w.lift = 0;
      if (height !== w.floor) {
        w.floor = height;
        for (const c of chunks.values()) c.dirty = true;
        notify(
          "Этаж " +
            height +
            " / " +
            s.floors +
            " · " +
            Math.round(playerHeight()) +
            " м",
        );
        sound(162, 0.13);
      }
    }
    return true;
  }
  return false;
}
