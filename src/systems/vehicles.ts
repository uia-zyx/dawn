import { expeditionFuelPerMeter } from "../config/expedition";
import { sky } from "./weather";
import { bogStep, mudDepth, vehicleSpec, type VehicleStyle } from "../config/offroad";
import { elevation, roadDistance, terrain } from "../engine/region";
import { waterDepth } from "../engine/river";
import { crush, emptyPanels, impactPanel, repairPanels, waterPhysics } from "../config/vehiclePhysics";
import { rutAt } from "../engine/ruts";
import { workMud } from "./mudRuts";
import { balance } from "../config/balance";
import type { Car } from "../engine/types";
import { clamp, dist } from "../engine/math";
import { chunks } from "../engine/world";
import { obstacleAt, moveEntity, damageObject, vehicleObstacleAt } from "../engine/collision";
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
  if (world.floor !== 1 || world.lift) return null;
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

      if (!obstacleAt(x, z, 0.4, 1) && !vehicleObstacleAt(x,z,.4,1)) {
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

  if(world.floor!==1 || world.lift)return;
  let car = nearestCar();

  if (car) {
    world.player.car = car;
    world.player.x = car.x;
    world.player.z = car.z;
    world.reloadTime = 0;
    world.mouseDown = false;

    sound(95, 0.45, 0.12, "sawtooth");

    notify((car.waterlog??0)>=.87 ? "Двигатель залит · E — выйти из машины" :
      "WASD — ЕХАТЬ · ПРОБЕЛ — ТОРМОЗ");
  }
}

export function updateDriving(dt: number) {
  let car = world.player.car;

  if (!car) return;

  let throttle = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0);

  let steer = (keys.KeyA ? 1 : 0) - (keys.KeyD ? 1 : 0);
  const oldX=car.x,oldZ=car.z;
  const s=Math.sin(car.angle), c=Math.cos(car.angle);
  const water=waterDepth(car), intake=waterDepth({x:car.x+s*1.35,z:car.z+c*1.35});
  const wet=waterPhysics(water,intake,car.waterlog??0,dt,car.style);
  const priorFlood=(car.waterlog??0)>=.87;
  car.waterlog=wet.waterlog;
  if (wet.stalled&&!priorFlood) notify("ДВИГАТЕЛЬ ЗАЛИТ · E — ВЫЙТИ ИЗ МАШИНЫ");
  else if(water>.16&&!car.flooded)notify("МАШИНА В ВОДЕ · на мелководье сдавайте назад");
  car.flooded=water>.16;
  const panels=car.panels??emptyPanels();
  const leftRut=rutAt(car.x-c*.88,car.z+s*.88),rightRut=rutAt(car.x+c*.88,car.z-s*.88);
  const wheelTrack=(leftRut+rightRut)*.5;
  steer+= (panels.right-panels.left)*.22 + (rightRut-leftRut)*.36;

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
  const depth=Math.min(1,mudDepth(terrain(car.x,car.z),sky.rain)+wheelTrack*1.6);
  const effectiveMud=Math.max(depth,water>0&&water<.7 ? .48-.24*water : 0);
  world.mud=depth;
  const wasStuck=(car.bog?.sink??0)>.79;
  car.bog=bogStep(car.bog??{sink:0,last:0,release:0},effectiveMud,wet.stalled?0:throttle,car.speed,spec.grip,dt);
  const stuck=car.bog.sink>.79;
  if(stuck&&!wasStuck) notify("МАШИНА В ГРЯЗИ · чередуйте вперёд и назад");
  const power=Math.max(.08,1-car.bog.sink*.88)*(car.bog.release>0?1.38:1)*wet.power*(1-panels.front*.49);
  if(throttle&&Math.random()<dt*8){
    if(water>.03)burst(car.x-s*.85,.09,car.z-c*.85,0x91b6bd,3,.75);
    else if(depth>.56)burst(car.x,.18,car.z,0x514031,2,.8);
  }
  car.speed +=
    (throttle * (throttle * car.speed < 0 ? 22 : spec.power) * power -
      grade * 6 -
      car.speed * ((rough ? 0.83 : 0.16)+depth*1.1+wet.drag)) *
    dt;
  car.braking = keys.Space || throttle * car.speed < 0;
  car.wheel = ((car.wheel ?? 0) + ((car.speed+(throttle&&!wet.stalled?throttle*car.bog.sink*4:0))*dt)/.38) % (Math.PI * 2);
  car.steer =
    (car.steer ?? 0) + (steer * 0.52 - (car.steer ?? 0)) * Math.min(1, dt * 7);

  if (!throttle) car.speed *= Math.exp(-1.25 * dt);

  if (keys.Space) car.speed *= Math.exp(-4.5 * dt);

  const limit=spec.top*(1-depth*.48)*(stuck?.23:1)*wet.top*(1-Math.max(panels.left,panels.right)*.23);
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
      (rough ? 0.69 : 1) * (1-depth*.5)*wet.traction*(1-wheelTrack*.75-Math.max(panels.left,panels.right)*.18);

  const targetVX = Math.sin(car.angle) * car.speed;
  const targetVZ = Math.cos(car.angle) * car.speed;

  car.vx += (targetVX - car.vx) * Math.min(1, dt * grip);
  car.vz += (targetVZ - car.vz) * Math.min(1, dt * grip);

  car.hitCD -= dt;

  let impactSpeed = Math.abs(car.speed);

  const moveX=car.vx*dt,moveZ=car.vz*dt;
  const other=world.cars.find(o=>o!==car&&Math.abs(o.x-car.x)<5&&Math.abs(o.z-car.z)<5&&
     bodyHit(car,o,moveX,moveZ));
  const hit=other ? null : moveEntity(car,moveX,moveZ,1.05);
  workMud(car,oldX,oldZ,wet.stalled?0:throttle,dt);
  car.heightOffset = -Math.min(1.9,water*.76)-Math.min(.27,car.bog.sink*.25);
  if(other&&car.hitCD<=0&&impactSpeed>1){
    const dx=other.x-car.x,dz=other.z-car.z;
    damageCar(car,impactSpeed,dx,dz);
    if(other.hp>0)damageCar(other,impactSpeed*.66,-dx,-dz);
    car.speed*=-.23;
    car.vx*=-.30;car.vz*=-.30;
    car.hitCD=.28;
    world.shake=.23;
  } else if(other) {
    car.speed*=.68; car.vx*=.68; car.vz*=.68;
  }

  if (hit && car.hitCD <= 0 && impactSpeed > 1) {
    damageObject(hit, impactSpeed * 9);

    damageCar(car,impactSpeed,hit.x-car.x,hit.z-car.z);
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

  if (water<=.04&&Math.abs(car.speed) > 8 && Math.random() < 0.3) {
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

// Project a nearby car into this car's local axes. Separate on retreat so
// a pair that loads touching can still back away.
function bodyHit(a:Car,b:Car,dx:number,dz:number){
  const px=b.x-a.x,pz=b.z-a.z;
  if(px*dx+pz*dz<=0)return false;
  const s=Math.sin(a.angle),c=Math.cos(a.angle), da=b.angle-a.angle;
  const x=(px-dx)*c-(pz-dz)*s,z=(px-dx)*s+(pz-dz)*c;
  const cross=Math.abs(Math.sin(da)),parallel=Math.abs(Math.cos(da));
  return Math.abs(x)<.92+.91*parallel+1.82*cross&&
    Math.abs(z)<1.82+1.82*parallel+.91*cross;
}
export function damageCar(car:Car,speed:number,dx:number,dz:number) {
  const panel=impactPanel(car.angle,dx,dz);
  car.panels=crush(car.panels??emptyPanels(),panel,speed);
  car.hp=Math.max(0,car.hp-Math.max(1,(speed-1)*.52+speed*speed*.022));
  if(speed>4)burst(car.x+dx*.22,waterDepth(car)>.3?.14:.78,car.z+dz*.22,0xc0ad89,6,2.4);
  if(car.hp<=0)explodeCar(car);
}
export function repairCar(car:Car,hp:number,fraction:number) {
  car.hp=Math.min(car.maxHp,car.hp+hp);
  if(car.panels)car.panels=repairPanels(car.panels,fraction);
  if(waterDepth(car)<.25)car.waterlog=Math.max(0,(car.waterlog??0)-fraction*2);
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
