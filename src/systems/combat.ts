import { hurtAnimal, wildlife,type Wildlife } from "./animals";
import {fireAtBird} from "./birdShot";
import { onPlayerFloor, wound } from "./survivors";
import { elevation } from "../engine/region";
import { weapons } from "../config/weapons";
import { rand } from "../engine/math";
import { obstacleAt, damageObject } from "../engine/collision";
import { burst } from "../systems/particles";
import { killZombie } from "../systems/infected";
import { sound, firing } from "../systems/audio";
import { world } from "../engine/state";
export function reload() {
  const w = weapons[world.currentWeapon];

  if (world.reloadTime > 0 || w.ammo >= w.mag || w.reserve <= 0) return;

  world.reloadTime = w.reload;
  sound(330, 0.14, 0.05);
}

// Стрельба и попадания

export function shoot(bird?:Wildlife) {
  const w = weapons[world.currentWeapon];

  if (w.ammo <= 0) {
    reload();
    return;
  }

  w.ammo--;
  if (world.currentWeapon < 4) world.flash = 0.095;
  if (world.currentWeapon < 4) world.gunshot = 0.8;
  world.shootCD = w.delay;

  world.shake = world.currentWeapon === 2 ? 0.22 : 0.09;

  firing(world.currentWeapon);

  const muzzleX = world.player.x + Math.sin(world.player.angle) * 0.8;
  const muzzleZ = world.player.z + Math.cos(world.player.angle) * 0.8;

  burst(muzzleX, 1.15, muzzleZ, 0xffcb50, 4, 2);

  for (let i = 0; i < w.pellets; i++) {
    if(bird){fireAtBird(bird,w.damage,w.spread,world.currentWeapon===2?17:30);continue;}
    let a = world.player.angle + rand(-w.spread, w.spread);

    const vx = Math.sin(a);
    const vz = Math.cos(a);

    let range = world.currentWeapon === 2 ? 17 : 30;

    let nearest = range;
    let target = null;
    let wall = null;

    // Пересечение луча с зомби

    for (const zombie of world.zombies) {
      if (world.floor > 1 || zombie.hp <= 0) continue;

      let dx = zombie.x - world.player.x;
      let dz = zombie.z - world.player.z;

      let along = dx * vx + dz * vz;

      if (along < 0 || along > nearest) continue;

      const side = Math.abs(dx * vz - dz * vx);

      if (side < zombie.radius + 0.12) {
        nearest = along;
        target = zombie;
      }
    }

    if (!world.lift)
      for (const person of world.people) {
        if(!onPlayerFloor(person))continue;
        const x = person.x - world.player.x,
          z = person.z - world.player.z,
          along = x * vx + z * vz;
        if (
          person.hp > 0 &&
          along > 0 &&
          along < nearest &&
          Math.abs(x * vz - z * vx) < 0.45
        ) {
          nearest = along;
          target = person;
        }
      }
    if(world.floor===1&&!world.lift)
      for(const animal of wildlife()){
        if(animal.hp<=0||animal.height>1.55)continue;
        const x=animal.x-world.player.x,z=animal.z-world.player.z,along=x*vx+z*vz;
        if(along>0&&along<nearest&&Math.abs(x*vz-z*vx)<animal.radius+.10){nearest=along;target=animal;}
      }
    // Проверка препятствий

    for (let t = 0.35; t < nearest; t += 0.19) {
      let x = world.player.x + vx * t;
      let z = world.player.z + vz * t;

      if (elevation(x, z) > elevation(world.player.x, world.player.z) + 1.4) {
        nearest = t;
        target = null;
        break;
      }
      const o = obstacleAt(x, z, 0.055);

      if (o) {
        wall = o;
        nearest = t;
        target = null;
        break;
      }
    }

    if(target&&"animalId" in target)hurtAnimal(target,w.damage);
    else if (target && "id" in target) wound(target, w.damage, true);
    else if (target) {
      target.hp -= w.damage;
      target.flash = 0.11;

      target.kx += vx * 1.4;
      target.kz += vz * 1.4;

      if (target.hp <= 0) killZombie(target);
    }

    if (wall) damageObject(wall, w.damage * 0.82);

    world.tracers.push({
      x: world.player.x + (vx * nearest) / 2,
      z: world.player.z + (vz * nearest) / 2,
      angle: a,
      length: nearest,
      life: 0.14,
    });
  }

  if (w.ammo === 0) reload();
}

// Машины
