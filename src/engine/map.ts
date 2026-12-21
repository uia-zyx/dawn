import { mission, routeArrow } from "../systems/expedition";
import { elevation, sites } from "./region";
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
    for (let i = 0; i < chunk.ground.length; i++) {
      const [x, y, z, , , depth, color] = chunk.ground[i];
      if (
        chunk.ground[i][4] !== 3.2 ||
        depth !== 1 ||
        Math.abs(x - world.player.x) > 39 ||
        Math.abs(z - world.player.z) > 39
      )
        continue;
      ctx.fillStyle =
        y < -1.9 ? "#387491" : "#" + color.toString(16).padStart(6, "0");
      ctx.fillRect(mx(x) - 1, mz(z) - 1, 2.4, 2.4);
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

  for (const p of sites)
    if (dist(p, world.player) < 38) {
      ctx.fillStyle = "#ede7cb";
      ctx.fillRect(mx(p.x) - 2, mz(p.z) - 2, 4, 4);
    }
  for (const car of world.cars) {
    if (car.hp <= 0 || dist(car, world.player) > 50) continue;

    ctx.fillStyle = "#67baff";
    ctx.fillRect(mx(car.x) - 2, mz(car.z) - 3, 5, 7);
  }

  if (world.lure && world.lure.until > world.elapsed) {
    ctx.strokeStyle = "#ef8cf5";
    ctx.beginPath();
    ctx.arc(mx(world.lure.x), mz(world.lure.z), 5, 0, Math.PI * 2);
    ctx.stroke();
  }

  for (const d of world.drops) {
    ctx.fillStyle = "#ffdf59";
    ctx.fillRect(mx(d.x) - 1, mz(d.z) - 1, 3, 3);
  }

  for (const s of world.people) {
    ctx.fillStyle = s.hp <= 0 ? "#999" : s.hostile ? "#ff543b" : "#4cf3ba";
    ctx.fillRect(mx(s.x) - 2, mz(s.z) - 2, 5, 5);
  }
  for (const z of world.zombies) {
    if (z.hp <= 0 || world.floor > 1) continue;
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
  const way=routeArrow();
  if(way&&dist(way,g)>12){
    const dx=way.x-world.player.x,dz=way.z-world.player.z;
    const k=Math.min(2.1,65/Math.max(1,Math.abs(dx),Math.abs(dz)));
    ctx.strokeStyle="#091d25";ctx.fillStyle="#76dffc";
    ctx.beginPath();
    ctx.arc(80+dx*k*(world.zone===4?-1:1),80+dz*k,5,0,Math.PI*2);
    ctx.fill();ctx.stroke();
  }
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
  const before=dynamic.offset;
  dynamic.offset+=Math.max(0,elevation(x,z));
  const gold = 0xffbc28;
  const m=mission();
  if(m){
    const y=0.1, color=[0x697956,0x617b89,0x987551][m.chapter];
    // Distinct props identifying an active search, crossing or relay.
    if(m.task==="search"){
      for(const side of [-1,1]){
        dynamic.box(x+side*2.7,y+.29,z,.64,.56,.63,color);
        dynamic.box(x+side*2.7,y+.59,z,.68,.07,.66,0x423629);
      }
    } else if(m.task==="cross"){
      for(const side of [-1,1]){
        dynamic.box(x+side*2.6,y+.69,z,.10,1.35,.13,0x494138);
        dynamic.box(x+side*2.6,y+1.23,z,.41,.26,.12,color);
      }
    } else {
      dynamic.box(x+2.7,y+.67,z-.75,.57,1.32,.42,color);
      dynamic.box(x+2.7,y+1.67,z-.75,.049,.76,.049,0x888173);
      dynamic.box(x+2.7,y+1.84,z-.75,.67,.06,.058,0x888173);
    }
  }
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
  dynamic.offset=before;
}
