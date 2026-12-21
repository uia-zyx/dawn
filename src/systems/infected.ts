import { wound } from "./survivors";
import { dist } from "../engine/math";
import { streamHorde } from "./persistence";
import { blocked } from "../engine/region";
import { balance } from "../config/balance";
import { pursue, clearLine } from "./navigation";
import type { Zombie } from "../engine/types";
import { rand } from "../engine/math";
import { obstacleAt, moveEntity, damageObject } from "../engine/collision";
import { explodeCar } from "../systems/vehicles";

import { hurtPlayer } from "../systems/player";
import { sound } from "../systems/audio";
import { notify } from "../systems/hud";
import { world } from "../engine/state";
export function spawnZombie() {
  let x = 0,
    z = 0;

  for (let attempt = 0; attempt < 12; attempt++) {
    let a = rand(0, Math.PI * 2);
    let r = rand(19, 28);

    x = world.player.x + Math.sin(a) * r;
    z = world.player.z + Math.cos(a) * r;

    if (!blocked(x, z) && !obstacleAt(x, z, 0.5)) break;
  }

  if (blocked(x, z) || obstacleAt(x, z, 0.5)) return;

  let roll = Math.random();

  let type = "normal";

  if (world.wave >= 2 && roll < 0.22) type = "runner";
  if (world.wave >= 3 && roll > 0.86) type = "tank";

  const tank = type === "tank";
  const runner = type === "runner";

  world.zombies.push({
    x,
    z,
    type,
    hp: tank
      ? 210 + Math.min(8, world.wave) * 8
      : runner
        ? 46
        : 65 + Math.min(8, world.wave) * 4,

    speed:
      (tank ? 1.15 : runner ? 4.1 : rand(1.35, 2.15)) +
      Math.min(world.wave * 0.035, 0.45),

    radius: tank ? 0.66 : 0.4,
    angle: 0,
    attack: rand(0, 0.6),
    step: rand(0, 6),
    flash: 0,
    kx: 0,
    kz: 0,
    dead: false,
  });
}

export function killZombie(z: Zombie, byPlayer = true) {
  if (z.fallenAt !== undefined) return;

  z.fallenAt = world.elapsed;
  z.memory = 0;
  z.kx = z.kz = 0;
  z.hp = 0;
  if (byPlayer) world.kills++;

  if (Math.random() < 0.23) {
    world.drops.push({
      x: z.x,
      z: z.z,
      type: Math.random() < 0.28 ? "med" : "ammo",
      life: 45,
    });
  }
}

export function updateZombies(dt: number) {
  streamHorde();
  world.waveTime += dt;

  if (world.waveTime >= balance.waveInterval) {
    world.waveTime = 0;
    world.wave++;

    notify("ВОЛНА " + world.wave + " · ОРДА УСИЛИЛАСЬ");

    sound(90, 0.8, 0.09, "sawtooth");
  }

  let night = world.dayTime < 6 || world.dayTime > 20;

  world.spawnTime -= dt;

  let limit = Math.min(balance.maxInfected, 3 + (night ? 2 : 0));

  if (world.spawnTime <= 0 && world.zombies.length < limit) {
    spawnZombie();

    world.spawnTime = rand(35, 65);
  }

  for (let i = 0; i < world.zombies.length; i++) {
    let z = world.zombies[i];

    if (z.fallenAt !== undefined) {
      if (
        world.elapsed - z.fallenAt >= 150 &&
        Math.hypot(z.x - world.player.x, z.z - world.player.z) > 14 &&
        !obstacleAt(z.x, z.z, z.radius)
      ) {
        z.hp = z.type === "tank" ? 120 : 45;
        z.fallenAt = undefined;
        z.attack = 1;
      }
      continue;
    }
    if (world.floor > 1) continue;

    z.attack -= dt;
    z.flash -= dt;
    const human = world.people
      .filter((p) => p.hp > 0 && dist(p, z) < 9 && clearLine(p, z, 0.31))
      .sort((a, b) => dist(a, z) - dist(b, z))[0];
    const victim =
      human && dist(human, z) < dist(world.player, z) ? human : world.player;
    const target = victim === world.player ? pursue(z, dt, night) : victim;
    if (!target) continue;
    let dx = target.x - z.x;
    let dz = target.z - z.z;

    let d = Math.hypot(dx, dz) || 0.001;

    z.angle = Math.atan2(dx, dz);

    z.step += dt * (z.type === "runner" ? 12 : 6);

    let mx = dx / d;
    let mz = dz / d;

    // Зомби стараются не накладываться друг на друга

    for (let j = 0; j < world.zombies.length; j++) {
      if (i === j || world.zombies[j].hp <= 0) continue;

      let other = world.zombies[j];

      let ox = z.x - other.x;
      let oz = z.z - other.z;

      let dd = ox * ox + oz * oz;

      if (dd > 0.0001 && dd < 0.85) {
        let factor = 0.35 / Math.sqrt(dd);

        mx += ox * factor;
        mz += oz * factor;
      }
    }

    let attackRange = world.player.car ? 1.85 : 0.95;

    if (
      dist(victim, z) > (victim === world.player ? attackRange : 1) ||
      !clearLine(z, victim)
    ) {
      let speed = z.speed * (night ? 1.16 : 1);

      let wall = moveEntity(
        z,
        (mx * speed + z.kx) * dt,
        (mz * speed + z.kz) * dt,
        z.radius,
      );

      if (wall && z.attack <= 0) {
        damageObject(wall, z.type === "tank" ? 32 : 9);
        z.attack = 0.68;
      }
    } else if (z.attack <= 0) {
      if ("id" in victim) wound(victim, 13);
      else if (world.player.car) {
        world.player.car.hp -= z.type === "tank" ? 12 : 5;

        if (world.player.car.hp <= 0) explodeCar(world.player.car);
      } else {
        hurtPlayer(z.type === "tank" ? 22 : z.type === "runner" ? 8 : 11);
      }

      z.attack = 1;
    }

    z.kx *= Math.exp(-5 * dt);
    z.kz *= Math.exp(-5 * dt);
  }
}

// Подбор предметов
