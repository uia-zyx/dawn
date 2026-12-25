import {announcePickup} from "../systems/lootFeedback";
import {collisionCandidates,collisionBoundsCandidates,invalidateObstacleIndex} from "./obstacleIndex";
import {doorBlocks,doorLeaf,doorPosts} from "./doorGeometry";
import {doorProgress,doorSide} from "./doorState";
import { cityDrivers } from "../systems/cityLife";
import { peaceful } from "../config/episode";
import {vehicleHull,boxBounds,sweepHull,type HullContact,type Box2} from "../config/vehicleSweep";
import { carBlocksStep, carOverlaps } from "./carFootprint";
import { collect } from "../systems/search";
import { atBuilding, ruinKey } from "./region";
import { inFloorOpening } from "./stairPlan";
import { damage } from "./world";
import { sites } from "./region";
let collapsing = false;
import { blocked, elevation } from "./region";
import { notify } from "../systems/hud";
import type { Car, Prop, Point } from "../engine/types";
import { CHUNK, chunks, destroyed } from "../engine/world";
import { burst } from "../systems/particles";
import { sound } from "../systems/audio";
import { world } from "../engine/state";
export function obstacleAt(x: number, z: number, radius = 0.4, floor = world.floor) {
  let minX = Math.floor((x - radius - 4.5) / CHUNK);
  let maxX = Math.floor((x + radius + 4.5) / CHUNK);

  let minZ = Math.floor((z - radius - 4.5) / CHUNK);
  let maxZ = Math.floor((z + radius + 4.5) / CHUNK);

  for (let cx = minX; cx <= maxX; cx++) {
    for (let cz = minZ; cz <= maxZ; cz++) {
      let chunk = chunks.get(cx + "," + cz);

      if (!chunk) continue;

      for (const o of collisionCandidates(chunk,chunk.objects,x,z,radius)) {
        if (
          (o.floor && o.floor !== floor) ||
          o.hp <= 0 ||
          (o.type!=="door"&&world.openDoors.has(o.id))
        )
          continue;
        if(o.type==="door"){
          const reach=Math.max(o.w,o.d)*1.5+radius;
          if(Math.abs(x-o.x)<reach&&Math.abs(z-o.z)<reach&&
            doorBlocks(o,doorSide(o),doorProgress(o),{x,z},radius))return o;
          continue;
        }

        const dx = Math.max(Math.abs(x - o.x) - o.w / 2, 0);

        const dz = Math.max(Math.abs(z - o.z) - o.d / 2, 0);

        if (dx * dx + dz * dz < radius * radius) return o;
      }
    }
  }

  return null;
}

/** Swept full bumper/side envelope vs actual solid Props. Nearby chunks
 * share the broad-phase index used by walking collision. Door leaves follow
 * their animated hinge rather than blocking a closed rectangle forever. */
export function vehicleWorldContact(car:Car,dx:number,dz:number):{prop:Prop;contact:HullContact}|null{
  if(Math.abs(dx)+Math.abs(dz)<1e-8)return null;
  const hull=vehicleHull(car),bounds=boxBounds(hull,dx,dz),floor=1;
  let best:{prop:Prop;contact:HullContact}|null=null;
  for(let cx=Math.floor((bounds.minX-4.5)/CHUNK);cx<=Math.floor((bounds.maxX+4.5)/CHUNK);cx++)
    for(let cz=Math.floor((bounds.minZ-4.5)/CHUNK);cz<=Math.floor((bounds.maxZ+4.5)/CHUNK);cz++){
      const chunk=chunks.get(cx+","+cz);if(!chunk)continue;
      for(const o of collisionBoundsCandidates(chunk,chunk.objects,bounds.minX,bounds.minZ,bounds.maxX,bounds.maxZ)){
        if((o.floor&&o.floor!==floor)||o.hp<=0||(o.type!=="door"&&world.openDoors.has(o.id)))continue;
        const boxes:Box2[]=o.type==="door"?
          [doorLeaf(o,doorSide(o),doorProgress(o)),...doorPosts(o)].map(q=>({x:q.x,z:q.z,angle:q.angle,halfW:q.w*.5,halfD:q.d*.5})):
          [{x:o.x,z:o.z,angle:0,halfW:o.w*.5,halfD:o.d*.5}];
        for(const box of boxes){
          const contact=sweepHull(hull,box,dx,dz);
          if(contact&&(!best||contact.time<best.contact.time))best={prop:o,contact};
        }
      }
    }
  return best;
}

// A wreck has a physical hull even if it can't be entered or repaired.
export function vehicleObstacleAt(x: number, z: number, radius = .4, floor = world.floor) {
  return floor === 1 ? world.cars.find(car => carOverlaps(car, x, z, radius)) : undefined;
}

export function moveEntity(
  entity: Point & { angle?: number },
  dx: number,
  dz: number,
  radius: number,
  floor = world.floor,
) {
  const foot = entity === world.player && !world.player.car && !world.lift && floor === 1;
  const can = (x: number, z: number) => {
    if (foot) {
      const blocks=(car:Car)=>
        Math.abs(x-car.x)<2.5+radius && Math.abs(z-car.z)<2.5+radius &&
        carBlocksStep(car,entity,x,z,radius);
      if(world.cars.some(blocks)||peaceful(world.episode)&&cityDrivers.some(({car})=>blocks(car)))return false;
    }
    if (
      entity === world.player &&
      world.floor > 1 &&
      !atBuilding({ x, z }, -0.65)
    )
      return false;
    if (floor>1 && "id" in entity) {
      const room=atBuilding(entity), next={x,z};
      if(!room || atBuilding(next,-.20)!==room || inFloorOpening(room,floor,next))return false;
    }
    const rise = Math.abs(elevation(x, z) - elevation(entity.x, entity.z));
    if ("radius" in entity) return !blocked(x, z) && rise < 0.71;
    if ("fuel" in entity) return rise < 0.81;
    return rise < 1.6;
  };
  let hit = null;

  let wall = obstacleAt(entity.x + dx, entity.z, radius, floor);

  if (!wall && can(entity.x + dx, entity.z)) entity.x += dx;
  else hit = wall;

  wall = obstacleAt(entity.x, entity.z + dz, radius, floor);

  if (!wall && can(entity.x, entity.z + dz)) entity.z += dz;
  else hit = wall;

  return hit;
}

export function damageObject(o: Prop, amount: number) {
  if (!o || o.hp <= 0) return;

  o.hp -= amount;
  o.chunk.dirty = true;

  burst(o.x, 0.9, o.z, o.color, 3, 2);

  if (o.hp > 0) {
    damage.set(o.id, o.hp);
    return;
  }
  damage.delete(o.id);

  destroyed.add(o.id);
  world.openDoors.delete(o.id);
  if (["tree", "pine", "fence"].includes(o.type)) {
    world.supplies.wood++;
    notify("+1 дерево");
    announcePickup([{id:"wood",count:1}]);
  }
  if (o.type === "crate") {
    collect(o);
    notify("Остатки припасов в рюкзаке · I");
  }

  let index = o.chunk.objects.indexOf(o);

  if (index !== -1) {o.chunk.objects.splice(index, 1);invalidateObstacleIndex(o.chunk);}

  burst(o.x, 1, o.z, o.color, 18, 5);
  if (["door", "window", "wall"].includes(o.type)) {
    const site = sites.find(
      (p) => Math.abs(p.x - o.x) <= p.radius && Math.abs(p.z - o.z) <= p.radius,
    );
    if (site) {
      const parts = [...chunks.values()]
        .flatMap((c) => c.objects)
        .filter(
          (q) =>
            Math.abs(q.x - site.x) <= site.radius &&
            Math.abs(q.z - site.z) <= site.radius &&
            ["door", "window", "wall"].includes(q.type),
        );
      const corners = parts.filter(
        (q) =>
          Math.abs(q.x - site.x) === site.radius &&
          Math.abs(q.z - site.z) === site.radius,
      );
      if (
        parts.length &&
        (parts.length <= 11 || corners.length <= 1) &&
        !collapsing
      ) {
        destroyed.add(ruinKey(site));
        if (atBuilding(world.player) === site) {
          world.floor = 1;
          world.lift = 0;
          for (const c of chunks.values()) c.dirty = true;
        }
        collapsing = true;
        for (const q of parts) damageObject(q, q.hp);
        collapsing = false;
        notify("Обрушение здания");
        world.shake = 0.45;
      }
    }
  }

  sound(85, 0.14, 0.07);
}

// Частицы
