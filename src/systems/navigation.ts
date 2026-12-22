import { localPath } from "../config/localPath";
import { atBuilding, blocked } from "../engine/region";
import { inFloorOpening } from "../engine/stairPlan";
import PF from "pathfinding";
import type { Zombie, Point } from "../engine/types";
import { world as w } from "../engine/state";
import { dist } from "../engine/math";
import { obstacleAt, vehicleObstacleAt } from "../engine/collision";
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
// Zombies often query overlapping 25x25 grids in the same AI tick.
// Cache only short-lived ground-floor occupancy, never actual collisions
// or shot visibility. Door motion is checked exactly when the actor moves.
let navStamp="",navElapsed=-Infinity;
const occupancy=new Map<number,Map<string,boolean>>();
function blockedGrid(x:number,z:number,r:number,floor:number){
  if(floor!==1)return blocked(x,z)||!!obstacleAt(x,z,r,floor);
  const stamp=w.seed+"|"+Math.floor(w.elapsed*6)+"|"+w.openDoors.size;
  if(stamp!==navStamp||w.elapsed<navElapsed){occupancy.clear();navStamp=stamp;}
  navElapsed=w.elapsed;
  let cache=occupancy.get(r);if(!cache){cache=new Map();occupancy.set(r,cache);}
  const k=x+","+z,old=cache.get(k);
  if(old!==undefined)return old;
  const value=blocked(x,z)||!!obstacleAt(x,z,r,1);
  if(cache.size<8192)cache.set(k,value);
  return value;
}
export function detour(z: Point & { radius: number }, target: Point, floor = w.floor) {
  const x = Math.floor(z.x) - 12,
    y = Math.floor(z.z) - 12;
  const grid = new PF.Grid(25, 25);
  const room=floor>1?atBuilding(z):undefined;
  for (let a = 0; a < 25; a++)
    for (let b = 0; b < 25; b++) {
      if (
        (room&&(atBuilding({x:x+a+.5,z:y+b+.5},-.2)!==room||inFloorOpening(room,floor,{x:x+a+.5,z:y+b+.5}))) ||
        blockedGrid(x+a+.5,y+b+.5,z.radius,floor)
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

export type GroundRoute = { path:Point[]; goal?:Point; recheck:number };
export const newGroundRoute=():GroundRoute=>({path:[],recheck:0});
function walkable(p:Point,r:number,floor:number,openDoors:boolean){
  if(blocked(p.x,p.z)||vehicleObstacleAt(p.x,p.z,r,floor))return false;
  const obstacle=obstacleAt(p.x,p.z,r,floor);
  return !obstacle||openDoors&&obstacle.type==="door";
}
function walkLine(from:Point,to:Point,r:number,floor:number,openDoors:boolean){
  const steps=Math.max(1,Math.ceil(dist(from,to)/.42)), indoor=floor>1?atBuilding(from):undefined;
  for(let i=1;i<=steps;i++){
    const t=i/steps,p={x:from.x+(to.x-from.x)*t,z:from.z+(to.z-from.z)*t};
    if(indoor&&(atBuilding(p,-.2)!==indoor||inFloorOpening(indoor,floor,p)))return false;
    if(!walkable(p,r,floor,openDoors))return false;
  }
  return true;
}
/** Cache paths per actor; seek alternates when an endpoint is obstructed,
 * unlike direct pushing into the nearest wall or teleporting past it. */
export function groundWaypoint(from:Point,to:Point,r:number,floor:number,openDoors:boolean,route:GroundRoute,now:number){
  while(route.path.length&&dist(from,route.path[0])<.31)route.path.shift();
  if(!route.goal||now>=route.recheck||(dist(route.goal,to)>2.0&&now>=route.recheck-.37)){
    const indoor=floor>1?atBuilding(from):undefined;
    route.goal={...to};
    route.recheck=now+.9;
    route.path=walkLine(from,to,r,floor,openDoors)?[{...to}]:
      localPath(from,to,p=>(!indoor||(atBuilding(p,-.2)===indoor&&!inFloorOpening(indoor,floor,p)))&&walkable(p,r,floor,openDoors));
    // Keep an explicit empty route on failure, so an actor never walks into
    // blocked water or tries to jump to a goal across an enclosure.
  }
  return route.path[0];
}
