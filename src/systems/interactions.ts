import {nearbyExploration} from "./exploration";
import {doorProgress,occupiedDoor} from "../engine/doorState";
import { nearbyCityChatter } from "./cityLife";
import { dachaInteract } from "./dachaDrive";
import { seatPose, toggleSeat } from "./seat";
import { poseState } from "../engine/humanPose";
import { hurtAnimal, wildlife, type Wildlife } from "./animals";
import { disarmed } from "./episode";
import { nearbyPerson, speak, wound } from "./survivors";
import { nearbyAction } from "./search";
import { world as w } from "../engine/state";
import { chunks } from "../engine/world";
import { damageObject } from "../engine/collision";
import { dist } from "../engine/math";
import { clearLine } from "./navigation";
import { notify } from "./hud";
import { balance } from "../config/balance";
import { killZombie } from "./infected";
import { sound } from "./audio";
import { toggleCar } from "./vehicles";
import type { Prop } from "../engine/types";
export function nearDoor() {
  if (w.player.car || w.floor > 1) return;
  let result:Prop|undefined,nearest=2.2;
  for (const chunk of chunks.values())
    for (const o of chunk.objects)
      if (o.type === "door" && o.hp>0){
        const d=dist(o,w.player);
        if(d<nearest){nearest=d;result=o;}
      }
  return result;
}
export function interact() {
  if (seatPose()) return toggleSeat();
  if (dachaInteract()) return;
  const action = disarmed()?undefined:nearbyAction();
  if (action) return action.run();
  const discovery=nearbyExploration();
  if(discovery)return discovery.run();
  const door = nearDoor();
  const person = nearbyPerson();
  if (w.floor > 1) return person ? speak(person) : notify("Спуститесь на первый этаж по лестнице");
  if (!door && person) return speak(person);
  const passerby=!door&&nearbyCityChatter();
  if(passerby)return notify(passerby);
  if (!door && toggleSeat()) return;
  if (!door) return disarmed()?undefined:toggleCar();
  if (w.openDoors.has(door.id)) {
    if (occupiedDoor(door)) return notify("Проход занят");
    w.openDoors.delete(door.id);
  } else w.openDoors.add(door.id);
  doorProgress(door);
  sound(w.openDoors.has(door.id)?178:126,.16,.055,"triangle");
}
export function melee() {
  const p = w.player;
  if (disarmed() || seatPose() || p.car || p.stamina < balance.meleeCost || w.shootCD > 0) return;
  poseState(p).meleeAt=w.elapsed;
  p.stamina -= balance.meleeCost;
  w.shootCD = 0.42;
  sound(110, 0.14);
  const target = w.zombies
    .filter(
      (z) =>
        w.floor === 1 &&
        z.hp > 0 &&
        dist(z, p) < balance.meleeReach &&
        clearLine(p, z),
    )
    .sort((a, b) => dist(p, a) - dist(p, b))[0];
  if (target) {
    target.hp -= balance.meleeDamage;
    target.flash = 0.18;
    if (target.hp <= 0) killZombie(target);
    return;
  }
  if(w.floor===1&&!w.lift){
    let nearest=balance.meleeReach;
    let animal:Wildlife|undefined;
    for(const a of wildlife()){
      const gap=dist(a,p);
      if(a.hp>0&&a.height<1.45&&gap<nearest&&clearLine(p,a)){animal=a;nearest=gap;}
    }
    if(animal)return hurtAnimal(animal,balance.meleeDamage);
  }
  const person = nearbyPerson();
  if (person && dist(person, p) < balance.meleeReach)
    return wound(person, balance.meleeDamage, true);
  const door = nearDoor();
  if(door){
    damageObject(door,balance.meleeDamage);
    notify(door.hp<=0?"Дверь разрушена":"Дверь повреждена");
    return;
  }
  let near: Prop | undefined;
  for (const c of chunks.values())
    for (const o of c.objects)
      if (
        (!o.floor || o.floor === w.floor) &&
        dist(p, o) < balance.meleeReach &&
        (!near || dist(p, o) < dist(p, near))
      )
        near = o;
  if (near) damageObject(near, balance.meleeDamage);
}
