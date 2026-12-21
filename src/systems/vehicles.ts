import { expeditionFuelPerMeter } from "../config/expedition";
import { sky } from "./weather";
import { bogStep, mudDepth, vehicleSpec, type VehicleStyle } from "../config/offroad";
import { elevation, roadDistance, terrain } from "../engine/region";
import { swimming } from "../engine/river";
import { balance } from "../config/balance";
import type { Car } from "../engine/types";
import { clamp, dist } from "../engine/math";
import { chunks } from "../engine/world";
import { obstacleAt, moveEntity, damageObject } from "../engine/collision";
import { burst } from "../systems/particles";
import { hurtPlayer } from "../systems/player";
import { killZombie } from "../systems/infected";
import { sound, noise } from "../systems/audio";
import { keys } from "../systems/input";
import { notify } from "../systems/hud";
import { world } from "../engine/state";
export function createCar(x: number, z: number, color: number, angle = 0, style:VehicleStyle="sedan") {
  const car:Car = {
    style,
    x,
    z,
    fuel: 100,
    angle,
    color,
    speed: 0,
    vx: 0,
    vz: 0,
    hp: 160,
    maxHp: 160,
    hitCD: 0,
  };

  world.cars.push(car);
  return car;
}

export function nearestCar() {
  let best = null;
  let distance = 3.4;

  for (const car of world.cars) {
    let d = dist(world.player, car);

    if (car.hp > 0 && d < distance) {
      best = car;
      distance = d;
    }
  }

  return best;
}

export function toggleCar() {
  if (world.player.car) {
    let car = world.player.car;

    for (let i = 0; i < 12; i++) {
      let a = car.angle + Math.PI / 2 + (i * Math.PI) / 6;
      let x = car.x + Math.sin(a) * 2.1;
      let z = car.z + Math.cos(a) * 2.1;

      if (!obstacleAt(x, z, 0.4)) {
        world.player.x = x;
        world.player.z = z;

        world.player.car = null;
        car.speed = car.vx = car.vz = 0;
        world.player.invincible = 0.7;

        sound(180, 0.12);
        return;
      }
    }

    notify("НЕТ МЕСТА ДЛЯ ВЫХОДА");
    return;
  }

  let car = nearestCar();

  if (car) {
    world.player.car = car;
    world.player.x = car.x;
    world.player.z = car.z;
    world.reloadTime = 0;
    world.mouseDown = false;

    sound(95, 0.45, 0.12, "sawtooth");

    notify("WASD — ЕХАТЬ · ПРОБЕЛ — ТОРМОЗ");
  }
}

export function updateDriving(dt: number) {
  let car = world.player.car;

  if (!car) return;

  let throttle = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0);

  let steer = (keys.KeyA ? 1 : 0) - (keys.KeyD ? 1 : 0);

  if (car.fuel <= 0) throttle = 0;
  car.fuel = Math.max(
    0,
    car.fuel - Math.abs(car.speed) * dt * (!world.survival && world.choices.length>=13 ? expeditionFuelPerMeter : balance.fuelPerMeter),
  );
  const grade =
    elevation(car.x + Math.sin(car.angle), car.z + Math.cos(car.angle)) -
    elevation(car.x, car.z);
  const rough = roadDistance(car.x, car.z) > 4;
  const spec = vehicleSpec(car.style);
  const depth=mudDepth(terrain(car.x,car.z),sky.rain);
  world.mud=depth;
  const wasStuck=(car.bog?.sink??0)>.79;
  car.bog=bogStep(car.bog??{sink:0,last:0,release:0},depth,throttle,car.speed,spec.grip,dt);
  const stuck=car.bog.sink>.79;
  if(stuck&&!wasStuck) notify("МАШИНА В ГРЯЗИ · чередуйте вперёд и назад");
  const power=Math.max(.08,1-car.bog.sink*.88)*(car.bog.release>0?1.38:1);
  if(throttle&&depth>.56&&Math.random()<dt*8)
    burst(car.x,.18,car.z,0x514031,2,.8);
  car.speed +=
    (throttle * (throttle * car.speed < 0 ? 22 : spec.power) * power -
      grade * 6 -
      car.speed * ((rough ? 0.83 : 0.16)+depth*1.1)) *
    dt;
  car.braking = keys.Space || throttle * car.speed < 0;
  car.wheel = ((car.wheel ?? 0) + (car.speed * dt) / 0.38) % (Math.PI * 2);
  car.steer =
    (car.steer ?? 0) + (steer * 0.52 - (car.steer ?? 0)) * Math.min(1, dt * 7);

  if (!throttle) car.speed *= Math.exp(-1.25 * dt);

  if (keys.Space) car.speed *= Math.exp(-4.5 * dt);

  const limit=spec.top*(1-depth*.48)*(stuck?.23:1);
  car.speed = clamp(car.speed, -Math.min(10,limit), limit);

  let turn = Math.min(1, Math.abs(car.speed) / 4);

  car.angle +=
    car.steer *
    turn *
    dt *
    (4.4 - Math.abs(car.speed) * 0.084) *
    Math.sign(car.speed || 1);

  const grip = keys.Space
    ? 2.1
    : (8 - 3 * sky.rain - 4.2 * sky.snow - 0.5 * sky.storm) *
      (rough ? 0.69 : 1) * (1-depth*.5);

  const targetVX = Math.sin(car.angle) * car.speed;
  const targetVZ = Math.cos(car.angle) * car.speed;

  car.vx += (targetVX - car.vx) * Math.min(1, dt * grip);
  car.vz += (targetVZ - car.vz) * Math.min(1, dt * grip);

  car.hitCD -= dt;

  let impactSpeed = Math.abs(car.speed);

  if (swimming({ x: car.x + car.vx * dt, z: car.z + car.vz * dt })) {
    car.vx = car.vz = car.speed = 0;
    notify("Найдите мост · пешком можно переплыть");
  }
  let hit = moveEntity(car, car.vx * dt, car.vz * dt, 1.05);

  if (hit && car.hitCD <= 0 && impactSpeed > 1) {
    damageObject(hit, impactSpeed * 9);

    car.hp -= Math.max(1, impactSpeed * 0.43);
    car.speed *= hit.hp <= 0 ? 0.72 : -0.15;

    car.vx *= 0.25;
    car.vz *= 0.25;

    car.hitCD = 0.22;
    world.shake = 0.28;

    noise(0.18, 0.15);
  }

  for (const z of world.zombies) {
    if (z.hp <= 0) continue;

    if (Math.hypot(z.x - car.x, z.z - car.z) < 1.65 && impactSpeed > 3.5) {
      z.hp -= impactSpeed * 17;

      z.kx = car.vx;
      z.kz = car.vz;

      if (z.hp <= 0) killZombie(z);

      car.speed *= 0.96;
    }
  }

  if (Math.abs(car.speed) > 8 && Math.random() < 0.3) {
    burst(
      car.x - Math.sin(car.angle) * 1.7,
      0.15,
      car.z - Math.cos(car.angle) * 1.7,
      0x837e71,
      1,
      1,
    );
  }

  world.player.x = car.x;
  world.player.z = car.z;
  world.player.angle = car.angle;

  if (car.hp <= 0) explodeCar(car);
}

export function explodeCar(car: Car) {
  if (car.exploded) return;

  car.exploded = true;
  car.hp = 0;
  car.speed = 0;

  burst(car.x, 0.8, car.z, 0xff7722, 55, 8);
  burst(car.x, 1, car.z, 0x343434, 35, 6);

  noise(0.7, 0.5);
  sound(80, 0.5, 0.17, "sawtooth");

  world.shake = 0.6;

  if (world.player.car === car) {
    world.player.car = null;
    world.player.invincible = 0;
    hurtPlayer(25);
    world.player.invincible = 1;
  }

  for (const z of world.zombies) {
    if (z.hp > 0 && dist(z, car) < 5) {
      z.hp = 0;
      killZombie(z);
    }
  }

  for (const chunk of chunks.values()) {
    for (const o of [...chunk.objects]) {
      if (o.floor && o.floor !== 1) continue;
      if (dist(o, car) < 4) damageObject(o, 120);
    }
  }

  notify("МАШИНА УНИЧТОЖЕНА");
}

// Зомби
