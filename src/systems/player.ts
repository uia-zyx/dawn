import { cursorHeading, walkDirection } from "../config/walkDirection";
import { walkMode } from "./walkControls";
import { clearSeat, updateSeat } from "./seat";
import { approachPose, poseState } from "../engine/humanPose";
import { disarmed } from "./episode";
import { rutAt } from "../engine/ruts";
import { footingStep, mudDepth, tireSoil } from "../config/offroad";
import { terrain, atBuilding } from "../engine/region";

import { walkStairs } from "../engine/stairs";
import { swimming } from "../engine/river";
import { balance } from "../config/balance";
import { aim } from "../engine/render";
import { weapons } from "../config/weapons";
import { clamp } from "../engine/math";
import { moveEntity } from "../engine/collision";
import { updateDriving } from "../systems/vehicles";
import { shoot } from "../systems/combat";
import {aimedBird} from "./birdShot";
import { sound } from "../systems/audio";
import { keys, mouse } from "../systems/input";
import {touchInput} from "./touchInput";
import { gameOver } from "../systems/session";
import { notify } from "../systems/hud";
import { world } from "../engine/state";
export function updatePlayer(dt: number) {
  world.player.invincible = Math.max(0, world.player.invincible - dt);

  world.running = false;
  world.crouching = false;
  if (updateSeat(dt)) return;
  if (world.player.car) {
    updateDriving(dt);
    return;
  }

  const side = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
  const forward = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0);
  const bird=aimedBird(mouse.x,mouse.y);
  const aimPoint = bird??aim(mouse.x,mouse.y);
  world.player.angle=cursorHeading(world.player,aimPoint,world.player.angle);
  const {x:dx,z:dz}=touchInput.active?{x:touchInput.x,z:touchInput.y}:walkDirection(side,forward,world.player.angle,walkMode());
  world.player.moving = Math.hypot(dx,dz)>.001;

  world.crouching = !!keys.KeyC || touchInput.crouch;
  const running =
    !world.crouching &&
    world.vitals.rest > 0 &&
    (keys.ShiftLeft || keys.ShiftRight || touchInput.run) &&
    world.player.stamina > 1 &&
    world.player.moving;

  world.running = !!running;
  let speed = world.crouching
    ? balance.crouch
    : running
      ? balance.sprint
      : balance.walk;

  const mud=world.floor===1&&!world.lift&&!atBuilding(world.player,-.4) ? tireSoil(mudDepth(terrain(world.player.x,world.player.z),world.groundWetness),rutAt(world.player.x,world.player.z)*.62) : 0;
  world.mud=mud;
  const wasBogged=world.footSink>.78;
  world.footSink=footingStep(world.footSink,mud,!!world.player.moving,!!running,dt);
  if(!wasBogged&&world.footSink>.78) notify("НОГИ ВЯЗНУТ · отпустите бег, выбирайтесь шагом");
  speed*=1-world.footSink*.69;
  if(mud>.24) {
    speed*=1-mud*(running?.64:.43);
    if(world.player.moving&&(running||mud>.65)) world.player.stamina-=dt*mud*(running?9:2);
  }
  if (swimming(world.player)) {
    speed = world.player.stamina > 0 ? 2.45 : 1.15;
    world.player.stamina -= dt * 5;
    world.vitals.temp = Math.max(32, world.vitals.temp - 0.12 * dt);
  } else if (running) world.player.stamina -= dt * balance.staminaCost;
  else world.player.stamina += dt * 14;

  world.player.stamina = clamp(world.player.stamina, 0, 100);

  const priorX=world.player.x,priorZ=world.player.z;
  if (world.player.moving) {
    world.player.step += dt * (running ? 14 : 9);

    if (!walkStairs(dx * speed * dt, dz * speed * dt))
      moveEntity(world.player, dx * speed * dt, dz * speed * dt, 0.38);
  }

  world.player.angle=cursorHeading(world.player,aimPoint,world.player.angle);

  const p=world.player;
  const a=poseState(p);
  const movedX=p.x-priorX,movedZ=p.z-priorZ, movement=Math.hypot(movedX,movedZ);
  const motion=Math.min(1,movement/Math.max(.0001,speed*dt)*1.28);
  a.move=approachPose(a.move,motion,dt,13);
  a.run=approachPose(a.run,running?1:0,dt,9);
  a.low=approachPose(a.low,world.crouching?1:0,dt,12);
  a.swim=approachPose(a.swim,swimming(p)?1:0,dt,9);
  a.aim=approachPose(a.aim,world.mouseDown||world.flash>0||world.shootCD>0&&world.gunshot>.35?1:0,dt,12);
  if(movement>.00001){
    const c=Math.cos(p.angle),s=Math.sin(p.angle);
    a.strafe=approachPose(a.strafe,(movedX*c-movedZ*s)/movement,dt,16);
    a.forward=approachPose(a.forward,(movedX*s+movedZ*c)/movement,dt,16);
  }
  a.phase=(a.phase+dt*a.move*(9.6+a.run*4.9-a.low*2))%(Math.PI*2);
  world.shootCD -= dt;

  if (world.reloadTime > 0) {
    world.reloadTime -= dt;

    if (world.reloadTime <= 0) {
      let w = weapons[world.currentWeapon];
      let n = Math.min(w.mag - w.ammo, w.reserve);

      w.ammo += n;
      w.reserve -= n;

      sound(600, 0.08, 0.04);
    }
  }

  if (
    !disarmed() && (world.mouseDown || world.queuedShot) &&
    world.shootCD <= 0 &&
    world.reloadTime <= 0
  ) {
    world.queuedShot = false;
    shoot(bird);
  }
}

export function hurtPlayer(amount: number) {
  if (world.player.invincible > 0) return;
  clearSeat();

  if (amount >= 10 && Math.random() < 0.23) world.vitals.bleeding = true;
  world.player.hp -= amount * world.difficulty;
  world.player.invincible = 0.43;
  poseState(world.player).hurtAt=world.elapsed;

  world.damageFlash = 0.7;
  world.shake = 0.22;

  sound(120, 0.16, 0.1, "sawtooth");

  if (world.player.hp <= 0) {
    world.player.hp = 0;
    gameOver();
  }
}

export function heal() {
  if (world.player.meds <= 0) {
    notify("НЕТ АПТЕЧЕК");
    return;
  }

  if (world.player.hp >= 100) return;

  world.player.meds--;
  world.vitals.bleeding = false;
  world.player.hp = Math.min(100, world.player.hp + 45);

  notify("+45 ЗДОРОВЬЯ");
  sound(850, 0.2, 0.05, "sine");
}
