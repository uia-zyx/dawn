import { channel, bridge, center } from "./river";
import { dynamic } from "../engine/render";
import { dist } from "../engine/math";
import { chunks } from "../engine/world";
import { goal } from "../systems/radio";
import { world } from "../engine/state";
export const map = document.createElement("canvas");
export const ctx = map.getContext("2d")!;

export function drawMap() {
  ctx.fillStyle = "#21342a";
  ctx.fillRect(0, 0, 160, 160);
  if (world.zone === 1) {
    ctx.fillStyle = "#bbb";
    ctx.fillText("НЕТ СИГНАЛА", 40, 80);
    return;
  }

  let scale = 2.1;

  const mx = (x: number) =>
    80 + (x - world.player.x) * scale * (world.zone === 4 ? -1 : 1);
  const mz = (z: number) => 80 + (z - world.player.z) * scale;

  for (const chunk of chunks.values()) {
    ctx.fillStyle = "#576064";

    ctx.fillRect(mx(chunk.x0), mz(chunk.z0), 8 * scale, 32 * scale);

    ctx.fillRect(mx(chunk.x0), mz(chunk.z0), 32 * scale, 8 * scale);

    if (channel(chunk.z0) === 0) {
      ctx.fillStyle = "#365f78";
      for (let i = 0; i < 32; i += 2)
        if (!bridge(chunk.x0 + i))
          ctx.fillRect(
            mx(chunk.x0 + i),
            mz(chunk.z0 + center(chunk.x0 + i) - 5),
            2 * scale + 0.4,
            10 * scale,
          );
    }
    for (const o of chunk.objects) {
      if (!["wall", "tree", "pine", "bus"].includes(o.type)) continue;

      ctx.fillStyle = o.type === "wall" ? "#ad9d83" : "#416346";

      ctx.fillRect(
        mx(o.x - o.w / 2),
        mz(o.z - o.d / 2),
        Math.max(2, o.w * scale),
        Math.max(2, o.d * scale),
      );
    }
  }

  for (const car of world.cars) {
    if (car.hp <= 0 || dist(car, world.player) > 50) continue;

    ctx.fillStyle = "#67baff";
    ctx.fillRect(mx(car.x) - 2, mz(car.z) - 3, 5, 7);
  }

  for (const d of world.drops) {
    ctx.fillStyle = "#ffdf59";
    ctx.fillRect(mx(d.x) - 1, mz(d.z) - 1, 3, 3);
  }

  for (const z of world.zombies) {
    ctx.fillStyle = z.type === "tank" ? "#ff941d" : "#ff5252";
    ctx.fillRect(mx(z.x) - 2, mz(z.z) - 2, 4, 4);
  }

  ctx.save();
  ctx.translate(80, 80);
  ctx.rotate(-world.player.angle);

  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.moveTo(0, 7);
  ctx.lineTo(-5, -5);
  ctx.lineTo(5, -5);
  ctx.closePath();
  ctx.fill();

  ctx.restore();

  ctx.strokeStyle = "#a0b8a3";
  ctx.strokeRect(0.5, 0.5, 159, 159);
}

// Интерфейс

export function marker() {
  const g = goal();
  if (!g || world.zone === 1) return;
  const dx = g.x - world.player.x,
    dz = g.z - world.player.z;
  const k = Math.min(2.1, 70 / Math.max(1, Math.abs(dx), Math.abs(dz)));
  ctx.save();
  ctx.translate(80 + dx * k * (world.zone === 4 ? -1 : 1), 80 + dz * k);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = "#ffbe36";
  ctx.fillRect(-5, -5, 10, 10);
  ctx.strokeStyle = "#181411";
  ctx.strokeRect(-5, -5, 10, 10);
  ctx.restore();
}
export function beacon() {
  const g = goal();
  if (!g || dist(g, world.player) > 38) return;
  const { x, z } = g;
  const gold = 0xffbc28;
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8;
    dynamic.box(
      x + 1.6 * Math.sin(a),
      0.16,
      z + 1.6 * Math.cos(a),
      0.46,
      0.06,
      0.12,
      gold,
      a,
    );
  }
  dynamic.box(x, 0.46, z, 1.3, 0.9, 0.7, 0x443f32);
  dynamic.box(x, 0.73, z + 0.36, 1, 0.2, 0.04, gold);
  dynamic.box(x - 0.48, 1.52, z, 0.05, 1.3, 0.05, 0x333333);
  const y = 2.7 + 0.17 * Math.sin(world.elapsed * 3);
  for (let i = -3; i <= 3; i++)
    dynamic.box(
      x,
      y + i * 0.14,
      z,
      0.14 * (4 - Math.abs(i)),
      0.15,
      0.14 * (4 - Math.abs(i)),
      gold,
      world.elapsed,
    );
}
