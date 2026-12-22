import { cityActivityActors } from "./cityLife";
import { keyLabel } from "../config/controls";
import { blocked, elevation } from "../engine/region";
import { obstacleAt } from "../engine/collision";
import { dynamic } from "../engine/render";
import { world as w } from "../engine/state";
import type { Chunk, Point, Prop } from "../engine/types";
import { chunks } from "../engine/world";
import { dist } from "../engine/math";
import { keys } from "./input";
import { notify } from "./hud";

const swingType = "playgroundSwing",
  pivot = 2.53,
  rope = 1.94,
  period = 2.8;
type SeatPose = Point & {
  kind: "bench" | "swing";
  y: number;
  angle: number;
  swing: number;
};
type Seat = {
  prop: Prop;
  anchor: Point;
  angle: number;
  since: number;
  amplitude: number;
};
let sitting: Seat | undefined;

const seats = new WeakMap<Chunk, Prop[]>();
function chunkSeats(chunk: Chunk) {
  let found = seats.get(chunk);
  if (!found) {
    found = chunk.objects.filter(
      (o) => o.type === "bench" || o.type === swingType,
    );
    seats.set(chunk, found);
  }
  return found;
}
export function nearbySeat() {
  if (sitting || w.player.car || w.floor !== 1 || w.lift) return;
  let nearest: Prop | undefined,
    range = 1.85;
  for (const chunk of chunks.values())
    for (const o of chunkSeats(chunk)) {
      if (o.hp <= 0 || (o.floor ?? 1) !== 1) continue;
      const r = dist(w.player, o);
      if (r > range || r < 0.45) continue;
      const occupied = w.people.some(
        (p) => p.hp > 0 && (p.floor ?? 1) === 1 && dist(p, o) < 0.57,
      )||cityActivityActors.some(p=>p.seated&&dist(p.person,o)<.61);
      const approach = [0.2, 0.4, 0.6, 0.8].every((t) => {
        const x = w.player.x + (o.x - w.player.x) * t,
          z = w.player.z + (o.z - w.player.z) * t;
        const obstacle = obstacleAt(x, z, 0.1, 1);
        return !blocked(x, z) && (!obstacle || obstacle === o);
      });
      if (!occupied && approach) {
        nearest = o;
        range = r;
      }
    }
  return nearest;
}
export function seatPose(): SeatPose | undefined {
  if (!sitting) return;
  const { prop, angle, since, amplitude } = sitting;
  const base = elevation(prop.x, prop.z);
  if (prop.type !== swingType)
    return {
      kind: "bench",
      x: prop.x,
      z: prop.z,
      y: base + 0.56,
      angle,
      swing: 0,
    };
  const elapsed = Math.max(0, w.elapsed - since);
  const swing = Math.sin(elapsed * ((Math.PI * 2) / period)) * amplitude;
  return {
    kind: "swing",
    x: prop.x,
    z: prop.z + Math.sin(swing) * rope,
    y: base + pivot - Math.cos(swing) * rope + 0.06,
    angle,
    swing,
  };
}
export function seatHint() {
  const interaction = "[" + keyLabel("KeyE") + "] ";
  if (sitting)
    return (
      interaction +
      "Встать" +
      (sitting.prop.type === swingType
        ? " · [" + keyLabel("Space") + "] Раскачаться"
        : " · Отдых")
    );
  const seat = nearbySeat();
  return seat
    ? interaction +
        (seat.type === swingType ? "Сесть на качели" : "Сесть на скамейку")
    : "";
}
export function clearSeat() {
  if (!sitting) return;
  sitting = undefined;
  w.mouseDown = w.queuedShot = false;
}
export function toggleSeat() {
  if (w.state !== "playing") return false;
  if (sitting) {
    clearSeat();
    return true;
  }
  const prop = nearbySeat();
  if (!prop) return false;
  const { x, z } = w.player;
  sitting = {
    prop,
    anchor: { x, z },
    angle: z >= prop.z ? 0 : Math.PI,
    since: w.elapsed,
    amplitude: 0,
  };
  w.player.moving = false;
  w.mouseDown = w.queuedShot = false;
  w.footSink = 0;
  if (prop.type === swingType)
    notify("Качели · удерживайте " + keyLabel("Space") + ", чтобы раскачаться");
  return true;
}
export function updateSeat(dt: number) {
  if (!sitting) return false;
  const { prop, anchor } = sitting;
  if (
    w.floor !== 1 ||
    w.lift ||
    w.player.car ||
    prop.hp <= 0 ||
    !chunks.has(prop.chunk.key) ||
    dist(anchor, w.player) > 0.3 ||
    keys.KeyW ||
    keys.KeyA ||
    keys.KeyS ||
    keys.KeyD
  ) {
    clearSeat();
    return false;
  }
  w.player.moving = false;
  w.player.angle = sitting.angle;
  w.mouseDown = w.queuedShot = false;
  w.mud = w.footSink = 0;
  w.player.stamina = Math.min(100, w.player.stamina + dt * 25);
  w.shootCD = Math.max(0, w.shootCD - dt);
  if (prop.type === swingType) {
    const target = keys.Space ? 0.62 : 0.16;
    sitting.amplitude +=
      (target - sitting.amplitude) * (1 - Math.exp(-1.9 * dt));
  } else w.vitals.rest = Math.min(100, w.vitals.rest + dt * 0.8);
  return true;
}
export function paintSwings() {
  const active = seatPose();
  for (const chunk of chunks.values())
    for (const o of chunkSeats(chunk)) {
      if (o.type !== swingType || o.hp <= 0 || dist(o, w.player) > 31) continue;
      const rider = sitting?.prop === o ? active : undefined;
      const base = elevation(o.x, o.z);
      const y = rider?.y ?? base + pivot - rope + 0.06,
        z = rider?.z ?? o.z;
      const top = base + pivot,
        rise = top - y,
        dz = z - o.z;
      const length = Math.hypot(rise, dz),
        pitch = Math.atan2(-dz, rise);
      for (const side of [-1, 1])
        dynamic.box(
          o.x + side * 0.37,
          (top + y) / 2,
          o.z + dz / 2,
          0.034,
          length,
          0.034,
          0x697077,
          0,
          pitch,
        );
      dynamic.box(o.x, y - 0.06, z, 0.87, 0.12, 0.43, 0xac693f);
      dynamic.box(o.x, y - 0.095, z, 0.84, 0.05, 0.38, 0x4c4946);
    }
}
