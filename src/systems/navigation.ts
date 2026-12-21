import { atBuilding, blocked } from "../engine/region";
import { inFloorOpening } from "../engine/stairPlan";
import PF from "pathfinding";
import type { Zombie, Point } from "../engine/types";
import { world as w } from "../engine/state";
import { dist } from "../engine/math";
import { obstacleAt } from "../engine/collision";
import { balance } from "../config/balance";
import { audibleLure } from "../config/lure";

export function clearLine(a: Point, b: Point, r = 0.06, floor = w.floor) {
  const steps = Math.ceil(dist(a, b) / 0.4);
  const room = r>.1&&floor>1 ? atBuilding(a) : undefined;
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const p={x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t};
    if (room && (atBuilding(p,-.2)!==room||inFloorOpening(room,floor,p))) return false;
    if (blocked(p.x,p.z) && r > 0.1)
      return false;
    if (obstacleAt(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t, r, floor))
      return false;
  }
  return true;
}
const finder = new PF.AStarFinder({
  diagonalMovement: PF.DiagonalMovement.OnlyWhenNoObstacles,
});
export function detour(z: Point & { radius: number }, target: Point, floor = w.floor) {
  const x = Math.floor(z.x) - 12,
    y = Math.floor(z.z) - 12;
  const grid = new PF.Grid(25, 25);
  const room=floor>1?atBuilding(z):undefined;
  for (let a = 0; a < 25; a++)
    for (let b = 0; b < 25; b++) {
      if (
        (room&&(atBuilding({x:x+a+.5,z:y+b+.5},-.2)!==room||inFloorOpening(room,floor,{x:x+a+.5,z:y+b+.5}))) ||
        blocked(x + a + 0.5, y + b + 0.5) ||
        obstacleAt(x + a + 0.5, y + b + 0.5, z.radius, floor)
      )
        grid.setWalkableAt(a, b, false);
    }
  const clamp = (n: number) => Math.max(0, Math.min(24, n));
  return finder
    .findPath(
      12,
      12,
      clamp(Math.floor(target.x) - x),
      clamp(Math.floor(target.z) - y),
      grid,
    )
    .slice(1)
    .map(([a, b]) => [a + x + 0.5, b + y + 0.5]);
}
export function pursue(z: Zombie, dt: number, night: boolean) {
  const p = w.player,
    d = dist(p, z);
  z.memory = (z.memory ?? 0) - dt;
  z.repath = (z.repath ?? 0) - dt;
  if (z.repath <= 0) {
    z.repath = 0.38 + Math.random() * 0.27;
    const noise =
      w.gunshot > 0
        ? 40
        : p.car && Math.abs(p.car.speed) > 1
          ? 22
          : p.moving
            ? w.crouching
              ? 0
              : w.running
                ? 11
                : 4
            : 1;
    const facing =
      (p.x - z.x) * Math.sin(z.angle) + (p.z - z.z) * Math.cos(z.angle) >
      d * 0.25;
    const visible =
      (facing || d < 1.6) &&
      d <
        balance.sight[w.weatherIndex] *
          (night ? 0.68 : 1) *
          (w.crouching ? 0.35 : 1) &&
      w.floor === 1 && !w.lift && clearLine(z, p, 0.06, 1);
    const hearing = balance.hearing[w.weatherIndex];
    const lure = audibleLure(z, w.lure, w.elapsed, hearing);
    if (visible || d < noise * hearing) {
      z.last = { x: p.x, z: p.z };
      z.memory = balance.memory;
    } else if (lure) {
      z.last = { x: lure.x, z: lure.z };
      z.memory = Math.min(balance.memory, Math.max(lure.until - w.elapsed, 0.6));
    }
    if (z.last && z.memory > 0)
      z.path = clearLine(z, z.last, z.radius, 1) ? [] : detour(z, z.last, 1);
  }
  if (!z.last || z.memory <= 0) return null;
  while (
    z.path?.length &&
    Math.hypot(z.x - z.path[0][0], z.z - z.path[0][1]) < 0.27
  )
    z.path.shift();
  const node = z.path?.[0];
  return node ? { x: node[0], z: node[1] } : z.last;
}
