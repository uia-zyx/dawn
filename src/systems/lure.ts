import { world as w } from "../engine/state";
import { aim, dynamic } from "../engine/render";
import { obstacleAt } from "../engine/collision";
import { blocked, elevation } from "../engine/region";
import { dist } from "../engine/math";
import { lureDuration } from "../config/lure";
import { notify } from "./hud";
import { sound } from "./audio";
import { save } from "./save";

export function throwLure(x: number, y: number) {
  const player = w.player;
  if (player.car || w.floor !== 1 || w.lift) return notify("Приманку можно бросить только с земли");
  if (w.lure && w.lure.until > w.elapsed) return notify("Приманка уже работает");
  if (!w.supplies.parts) return notify("Для приманки нужна 1 деталь");
  const target = aim(x, y), range = dist(target, player);
  if (!Number.isFinite(range) || range < 3) return notify("Наведи курсор дальше от себя");
  const dx = (target.x - player.x) / range, dz = (target.z - player.z) / range;
  let landing = { x: player.x, z: player.z };
  for (let distance = 0.5; distance <= Math.min(range, 16); distance += 0.5) {
    const next = { x: player.x + dx * distance, z: player.z + dz * distance };
    if (blocked(next.x, next.z) || obstacleAt(next.x, next.z, 0.16, 1)) break;
    landing = next;
  }
  if (dist(player, landing) < 2.5) return notify("Приманке мешает препятствие");
  w.supplies.parts--;
  w.lure = { ...landing, until: w.elapsed + lureDuration };
  sound(440, 0.22, 0.12, "triangle");
  notify("Приманка включена · манёвр на 10 секунд");
  save();
}

export function renderLure() {
  const lure = w.lure;
  if (!lure || lure.until <= w.elapsed || dist(lure, w.player) > 40) return;
  const y = elevation(lure.x, lure.z);
  dynamic.box(lure.x, y + 0.12, lure.z, 0.37, 0.23, 0.32, 0x3c4653);
  dynamic.box(lure.x, y + 0.27, lure.z, 0.12, 0.07, 0.12,
    Math.sin(w.elapsed * 16) > 0 ? 0xff81e0 : 0x804973);
}
