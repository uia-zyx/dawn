import {fastWheelDust} from "../config/wheelSpray";
import {touchInput} from "./touchInput";
import {vehicleHull,boxBounds,sweepHull,contactTravel,type HullContact} from "../config/vehicleSweep";
import {collisionVelocity,longitudinalSpeed,smoothSpeedLimit} from "../config/vehicleMotion";
import {roadAxleDefects} from "../engine/vehicleSupport";
import {tireSupports} from "../config/suspension";
import { collideDachaVan, registerDachaImpact } from "./dachaDrive";
import { cityDrivers } from "./cityLife";
import {drivingFuelLiters,spendFuel,tankLiters} from "../config/fuelTransfer";
import { sky } from "./weather";
import { bogStep, mudDepth, tireSoil, combineWheelSoil, vehicleSpec, type VehicleStyle } from "../config/offroad";
import { elevation, roadDistance, terrain } from "../engine/region";
import { waterDepth } from "../engine/river";
import {
  advanceVehicleFire, crush, detachesWheel, emptyPanels, fireCanStart, impactPanel,
  repairPanels, waterPhysics, wheelForImpact, wheelHandling, wheelPositions,
} from "../config/vehiclePhysics";
import { rutAt } from "../engine/ruts";
import { workMud } from "./mudRuts";
import type { Car } from "../engine/types";
import { clamp, dist } from "../engine/math";
import { obstacleAt, damageObject, vehicleObstacleAt, vehicleWorldContact } from "../engine/collision";
import { burst } from "../systems/particles";
import { hurtPlayer } from "../systems/player";
import { killZombie } from "../systems/infected";
import { sound, noise, carDoor, engineStart } from "../systems/audio";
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

    if (car.hp > 0 && car.wreckKind!=="burned" && !car.exploded && !(car.fire && car.fire>0) && d < distance) {
      best = car;
      distance = d;
    }
  }

  return best;
}

function leaveCar(car:Car) {
  for(const clear of [2.1,2.7,3.3,4.1,5.2])for(let i=0;i<12;i++){
    const a=car.angle+Math.PI/2+i*Math.PI/6;
    const x=car.x+Math.sin(a)*clear,z=car.z+Math.cos(a)*clear;
    if(obstacleAt(x,z,.4,1)||vehicleObstacleAt(x,z,.4,1))continue;
    world.player.x=x;
    world.player.z=z;
    world.player.car=null;
    car.speed=car.vx=car.vz=0;
    world.player.invincible=.7;
    carDoor();
    return true;
  }
  return false;
}
export function toggleCar() {
  if(world.player.car){
    if(!leaveCar(world.player.car))notify("НЕТ МЕСТА ДЛЯ ВЫХОДА");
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

    engineStart();

    notify((car.fire??0)>0 ? "АВТОМОБИЛЬ ГОРИТ · E — выйти из машины" : (car.waterlog??0)>=.87 ? "Двигатель залит · E — выйти из машины" :
      "WASD — ЕХАТЬ · ПРОБЕЛ — ТОРМОЗ");
  }
}

export function updateDriving(dt: number) {
  let car = world.player.car;

  if (!car || car.hp<=0 || car.exploded || (car.wreckKind==="burned" && !(car.fire&&car.fire>0))) return;

  let throttle = touchInput.active?-touchInput.y:(keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0);

  let steer = touchInput.active?-touchInput.x:(keys.KeyA ? 1 : 0) - (keys.KeyD ? 1 : 0);
  const braking=!!keys.Space||touchInput.brake;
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
  const wheelState=wheelHandling(car.wheelsLost??0);
  const defects=roadAxleDefects(car);
  const tireContact=([side,axle]:readonly [number,number],i:number)=>{
    const x=car.x+side*c+axle*s,z=car.z-side*s+axle*c;
    const at=terrain(x,z),rut=rutAt(x,z), ground=mudDepth(at,world.groundWetness);
    const broken=at.street<=3.65&&at.edge>3.2?defects[i]:0;
    return {rut,depth:tireSoil(ground,rut),broken};
  };
  const tires=tireSupports.map(tireContact);
  const brokenRoad=tires.reduce((n,t)=>n+t.broken,0)*.25;
  const leftRut=(tires[0].rut+tires[1].rut)*.5,rightRut=(tires[2].rut+tires[3].rut)*.5;
  const wheelTrack=(leftRut+rightRut)*.5;
  const unevenRoad=(tires[2].broken+tires[3].broken-tires[0].broken-tires[1].broken)*.12;
  steer+= (panels.right-panels.left)*.22 + (rightRut-leftRut)*.36 + unevenRoad + wheelState.pull;

  if (car.fuel <= 0) throttle = 0;
  const grade =
    elevation(car.x + Math.sin(car.angle), car.z + Math.cos(car.angle)) -
    elevation(car.x, car.z);
  const rough = roadDistance(car.x, car.z) > 4;
  const spec = vehicleSpec(car.style);
  const depth=combineWheelSoil(tires.map(t=>t.depth));
  const effectiveMud=Math.max(depth,water>0&&water<.7 ? .48-.24*water : 0);
  world.mud=depth;
  const wasStuck=(car.bog?.sink??0)>.79;
  car.bog=bogStep(car.bog??{sink:0,last:0,release:0},effectiveMud,wet.stalled?0:throttle,car.speed,spec.grip*wheelState.grip,dt);
  const stuck=car.bog.sink>.79;
  if(stuck&&!wasStuck) notify("МАШИНА В ГРЯЗИ · чередуйте вперёд и назад");
  const power=Math.max(.035,1-car.bog.sink*.965)*(car.bog.release>0?1.65:1)*wet.power*(1-panels.front*.49)*wheelState.power;
  const spinning=throttle!==0&&!wet.stalled;
  const dirty=(spinning||Math.abs(car.speed)>.3)?depth*(.026+car.bog.sink*.12):0;
  car.mudCoat=clamp((car.mudCoat??0)+dt*(dirty-(water>.12?.26:sky.rain*.012)),0,1);
  if(throttle&&Math.random()<dt*8){
    if(water>.03)burst(car.x-s*.85,.09,car.z-c*.85,0x91b6bd,3,.75);
    else if(depth>.34){
      const side=Math.random()<.5?-.95:.95;
      burst(car.x+s*-1.28+c*side,.19,car.z+c*-1.28-s*side,
        depth>.66?0x493729:0x735c44,3,.6+Math.min(2.2,Math.abs(car.speed)*.18+car.bog.sink));
    }
  }
  const enginePower=(throttle*car.speed<0?22:spec.power)*power;
  const rollingDrag=(rough?.83:.16)+brokenRoad*1.28+depth*1.1+car.bog.sink*depth*.85+wet.drag+wheelState.drag;
  car.speed=longitudinalSpeed(car.speed,throttle,enginePower,grade,rollingDrag,braking,dt);
  car.braking = braking || throttle * car.speed < 0;
  car.wheel = ((car.wheel ?? 0) + ((car.speed+(throttle&&!wet.stalled?throttle*car.bog.sink*4:0))*dt)/.38) % (Math.PI * 2);
  car.steer =
    (car.steer ?? 0) + (clamp(steer,-1,1) * 0.52 - (car.steer ?? 0)) * Math.min(1, dt * 7);

  const limit=spec.top*(1-depth*.48)*(stuck?.12:1)*wet.top*(1-Math.max(panels.left,panels.right)*.23)*wheelState.speed;
  car.speed = smoothSpeedLimit(car.speed,limit,spec.top,dt);

  let turn = Math.min(1, Math.abs(car.speed) / 4);

  car.angle +=
    car.steer *
    turn *
    dt *
    (4.4 - Math.abs(car.speed) * 0.084) *
    Math.sign(car.speed || 1);

  const grip = (braking
    ? 2.1
    : (8 - 3 * sky.rain - 4.2 * sky.snow - 0.5 * sky.storm) *
      (rough ? 0.69 : 1) * (1-depth*.5)*(1-brokenRoad*.28)*wet.traction*(1-wheelTrack*.75-Math.max(panels.left,panels.right)*.18))*wheelState.grip;

  const targetVX = Math.sin(car.angle) * car.speed;
  const targetVZ = Math.cos(car.angle) * car.speed;

  car.vx += (targetVX - car.vx) * Math.min(1, dt * grip);
  car.vz += (targetVZ - car.vz) * Math.min(1, dt * grip);

  car.hitCD -= dt;

  const travelSpeed=Math.hypot(car.vx,car.vz);

  const moveX=car.vx*dt,moveZ=car.vz*dt;
  const hull=vehicleHull(car),sweep=boxBounds(hull,moveX,moveZ);
  let nearest:{car:Car;contact:HullContact}|null=null;
  const consider=(o:Car)=>{
    if(o===car||o.x<sweep.minX-2.5||o.x>sweep.maxX+2.5||o.z<sweep.minZ-2.5||o.z>sweep.maxZ+2.5)return;
    const contact=sweepHull(hull,vehicleHull(o),moveX,moveZ);
    if(contact&&(!nearest||contact.time<nearest.contact.time))nearest={car:o,contact};
  };
  for(const o of world.cars)consider(o);
  for(const {car:o} of cityDrivers)consider(o);
  // Pick earliest physical contact rather than collection insertion order.
  const vehicleHit=nearest as {car:Car;contact:HullContact}|null;
  const worldHit=vehicleWorldContact(car,moveX,moveZ);
  const hitsVehicle=vehicleHit&&(!worldHit||vehicleHit.contact.time<=worldHit.contact.time);
  const other=hitsVehicle?vehicleHit.car:null;
  const hit=hitsVehicle?null:worldHit?.prop??null;
  const contact=hitsVehicle?vehicleHit.contact:worldHit?.contact??null;
  const progress=contactTravel(moveX,moveZ,contact);
  // Only velocity into the contact normal damages the body; along-wall
  // glancing movement retains tangential momentum.
  const impactSpeed=contact?Math.max(0,car.vx*contact.nx+car.vz*contact.nz):travelSpeed;
  // Preserve terrain step limits. A solid surface is not an invisible
  // centre-radius blocker, and the vehicle advances up to its bumper.
  const targetX=car.x+progress.dx,targetZ=car.z+progress.dz;
  if(Math.abs(elevation(targetX,targetZ)-elevation(car.x,car.z))<.81){
    car.x=targetX;car.z=targetZ;
  }else{car.vx*=.35;car.vz*=.35;car.speed*=.65;}
  // Account for actual traveled meters rather than wheel-speed across a wall;
  // stalled engines consume nothing, a spinning wheel still costs fuel.
  car.fuel=spendFuel(spec.liters,car.fuel,drivingFuelLiters(car.style,{
    meters:Math.hypot(car.x-oldX,car.z-oldZ),seconds:dt,throttle,mud:effectiveMud,
    water,broken:brokenRoad,grade:grade*Math.sign(throttle||car.speed||1),engineDamage:panels.front,
    stalled:wet.stalled,
  }));
  workMud(car,oldX,oldZ,wet.stalled?0:throttle,dt);
  car.heightOffset = -Math.min(1.9,water*.76)-Math.min(.37,car.bog.sink*.37);
  if(other&&car.hitCD<=0&&impactSpeed>1){
    if(world.episode?.step===1&&car.episodeRole==="dacha"&&other.episodeRole==="cross-traffic"){
      collideDachaVan(car,other);
      return;
    }
    const dx=other.x-car.x,dz=other.z-car.z;
    damageCar(car,impactSpeed,dx,dz);
    if(other.hp>0&&world.cars.includes(other))damageCar(other,impactSpeed*.66,-dx,-dz);
    if(world.player.car!==car||car.hp<=0)return;
    car.hitCD=.28;
    world.shake=.23;
  }
  if(hit&&car.hitCD<=0&&impactSpeed>1){
    damageObject(hit,impactSpeed*9);
    damageCar(car,impactSpeed,hit.x-car.x,hit.z-car.z);
    if(world.player.car!==car||car.hp<=0)return;
    car.hitCD=.22;
    world.shake=.28;
    noise(.18,.15);
  }
  if(contact&&(!hit||hit.hp>0)){
    // Slow contact is still solid but not destructive. Resolve the incoming
    // normal component even during cooldown, so repeated acceleration
    // against a barrier cannot build up invisible speed or jerk backwards.
    const response=collisionVelocity(car.vx,car.vz,contact.nx,contact.nz,impactSpeed>2?.15:0);
    car.vx=response.vx;car.vz=response.vz;
    const projected=car.vx*Math.sin(car.angle)+car.vz*Math.cos(car.angle);
    car.speed=Math.max(-spec.top,Math.min(spec.top,projected));
  }else if(hit){
    car.speed*=.72;car.vx*=.72;car.vz*=.72;
  }

  for (const z of world.zombies) {
    if (z.hp <= 0) continue;

    if (Math.hypot(z.x - car.x, z.z - car.z) < 1.65 && travelSpeed > 3.5) {
      z.hp -= travelSpeed * 17;

      z.kx = car.vx;
      z.kz = car.vz;

      if (z.hp <= 0) killZombie(z);

      car.speed *= 0.96;
    }
  }

  if (fastWheelDust(water,depth,car.speed,0) && Math.random() < 0.3 &&
      fastWheelDust(water,depth,car.speed,world.groundWetness,()=>terrain(car.x,car.z))) {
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

function detachWheel(car:Car,slot:number,impact:number) {
  if((car.wheelsLost??0)&(1<<slot))return;
  car.wheelsLost=(car.wheelsLost??0)|(1<<slot);
  const [side,forward]=wheelPositions[slot];
  const s=Math.sin(car.angle),c=Math.cos(car.angle);
  const kick=Math.min(5.5,impact*.25)*side;
  (car.looseWheels??=[]).push({
    slot,x:car.x+side*c+forward*s,z:car.z-side*s+forward*c,
    height:.43,vx:car.vx*.48+kick*c,vz:car.vz*.48-kick*s,vy:1.75,
    angle:car.angle,spin:car.wheel??0,life:8,
  });
  if(world.player.car===car)notify("КОЛЕСО ОТОРВАЛОСЬ · сцепление снижено");
}
export function damageCar(car:Car,speed:number,dx:number,dz:number) {
  const panel=impactPanel(car.angle,dx,dz), depth=waterDepth(car);
  car.panels=crush(car.panels??emptyPanels(),panel,speed);
  car.hp=Math.max(0,car.hp-Math.max(1,(speed-1)*.52+speed*speed*.022));
  if(detachesWheel(speed,car.panels[panel],panel==="left"||panel==="right")){
    const corner=wheelForImpact(car.angle,dx,dz,car.wheelsLost??0);
    if(corner!==undefined)detachWheel(car,corner,speed);
  }
  if(speed>4)burst(car.x+dx*.22,depth>.10?.14:.78,car.z+dz*.22,depth>.10?0xa4c6cf:0xc0ad89,6,2.4);
  if(!car.fire&&fireCanStart(depth,tankLiters(vehicleSpec(car.style).liters,car.fuel),speed,car.panels.front)){
    car.fire=23;
    car.wreckKind="burned";
    if(world.player.car===car)notify("АВТОМОБИЛЬ ГОРИТ · E — ВЫЙТИ");
  }
  if(world.episode?.step===1 && car.episodeRole==="dacha" && world.player.car===car &&
    (speed>=13 || car.hp<=0 || (car.fire??0)>0)){
    registerDachaImpact(car);
  }
  if(car.hp<=0)explodeCar(car);
}
export function repairCar(car:Car,hp:number,fraction:number) {
  car.hp=Math.min(car.maxHp,car.hp+hp);
  if(car.panels)car.panels=repairPanels(car.panels,fraction);
  if(waterDepth(car)<.25)car.waterlog=Math.max(0,(car.waterlog??0)-fraction*2);
  if(fraction>=.53&&car.wheelsLost){
    const slot=wheelPositions.findIndex((_,i)=>Boolean((car.wheelsLost??0)&(1<<i)));
    if(slot>=0){
      car.wheelsLost &= ~(1<<slot);
      car.looseWheels=car.looseWheels?.filter(w=>w.slot!==slot);
    }
  }
}

// Keeps the old call-site name for damage from infected; wrecking a vehicle
// no longer means detonating it. Submerged vehicles make only a small splash.
export function explodeCar(car: Car) {
  if (car.exploded) return;
  const wet=waterDepth(car)>.10;
  car.exploded=true;
  car.hp=car.speed=car.vx=car.vz=0;
  if(wet){
    car.fire=0;
    car.wreckKind="flooded";
    burst(car.x,.13,car.z,0xa4c6cf,11,.85);
    sound(120,.18,.07,"sine");
  } else {
    const burning=(car.fire??0)>0;
    car.wreckKind=burning?"burned":car.wreckKind??"crushed";
    burst(car.x,.76,car.z,0x535550,12,1.3);
    if(burning){
      burst(car.x,1.1,car.z,0xf5a34d,13,2.4);
      noise(.42,.3);
      if(dist(world.player,car)<14)world.shake=Math.max(world.shake,.32);
    }else noise(.24,.16);
  }
  if(world.player.car===car){
    const escaped=leaveCar(car);
    if(!escaped){
      // A blocked door must not strand the player inside a destroyed car.
      // Keep the car selected until an exit opens; no dead-car propulsion.
      notify("НЕТ МЕСТА ДЛЯ ВЫХОДА · E");
    }
    if(escaped&&!wet && world.episode?.driveImpact===undefined){
      world.player.invincible=0;
      hurtPlayer(12);
      world.player.invincible=1;
    }
  }
  if(dist(world.player,car)<22)notify(wet?"МАШИНА ЗАТОПЛЕНА":car.fire?"МАШИНА ГОРИТ":"МАШИНА НЕ НА ХОДУ");
}

export function updateVehicleDebris(dt:number) {
  for(const car of world.cars){
    const nearby=dist(car,world.player)<=62;
    if(!nearby&&!(car.fire&&car.fire>0))continue;
    const fire=car.fire??0;
    if(fire>0){
      const water=waterDepth(car);
      car.fire=advanceVehicleFire(fire,water,sky.rain,dt);
      if(car.fire>0){
        car.fuel=spendFuel(vehicleSpec(car.style).liters,car.fuel,dt*.35);
        car.hp=Math.max(0,car.hp-dt*Math.max(4.9,car.maxHp/16));
        if(car.hp<=0)explodeCar(car);
        if(nearby && world.floor===1 && !world.lift && world.episode?.driveImpact===undefined &&
          (world.player.car===car || !world.player.car&&dist(car,world.player)<3.15) &&
          Math.floor(world.elapsed)!==Math.floor(world.elapsed-dt))hurtPlayer(world.player.car===car?8:4);
        if(nearby&&Math.random()<dt*11&&world.particles.length<449){
          const x=car.x+Math.sin(car.angle)*1.13,z=car.z+Math.cos(car.angle)*1.13;
          world.particles.push({x,z,y:elevation(x,z)+1.08,vx:.32,vz:-.18,vy:4.7,
            color:0x414440,size:.23+Math.random()*.15,life:.45});
        }
      } else if(water>.10&&car.hp<=0)car.wreckKind="flooded";
      else if(nearby)notify("ПОЖАР ПОГАС");
    }
    for(const t of car.looseWheels??[]){
      if(t.life<=0)continue;
      t.life=Math.max(0,t.life-dt);
      const wet=waterDepth(t);
      const drag=Math.exp(-dt*(wet>.10?4.4:1.45));
      t.vx*=drag;t.vz*=drag;
      const x=t.x+t.vx*dt,z=t.z+t.vz*dt;
      if(obstacleAt(x,t.z,.28,1))t.vx*=-.27;else t.x=x;
      if(obstacleAt(t.x,z,.28,1))t.vz*=-.27;else t.z=z;
      t.vy-=dt*(wet>.1?7:13);
      t.height+=dt*t.vy;
      if(t.height<.35){t.height=.35;t.vy=Math.abs(t.vy)>.58?-t.vy*.24:0;}
      const speed=Math.hypot(t.vx,t.vz);
      if(speed>.14)t.angle=Math.atan2(t.vx,t.vz);
      t.spin=(t.spin+speed*dt/.32)%(Math.PI*2);
      if(t.life===0)t.height=.35;
    }
  }
}
