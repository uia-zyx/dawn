import {
  approachCrossing,
  projectDrive,
  roadCrashContact,
} from "../config/dachaDrive";
import { emptyPanels, impactPanel } from "../config/vehiclePhysics";
import { episodeMap } from "../engine/episodeLayout";
import { world as w } from "../engine/state";
import type { Car, Point } from "../engine/types";
import { dist } from "../engine/math";
import { noise, sound } from "./audio";
import { createCar, toggleCar } from "./vehicles";
import { notify } from "./hud";
import { keys } from "./input";
import { save } from "./save";
import { resumeGame } from "./session";

const active = () => w.episode?.step === 1 && episodeMap;
const tripCar = () => w.cars.find((c) => c.episodeRole === "dacha");
const crossCar = () => w.cars.find((c) => c.episodeRole === "cross-traffic");
const unsafeCar = (car:Car) => car.hp<=0 || (car.fire??0)>0 || (car.waterlog??0)>.86;
// Legacy saves can contain a burned car after the player left it. The
// genuine collision/fire already happened; don't demand boarding the wreck.
const crashWreck = (car:Car) => (car.fire??0)>0 ||
  (car.hp<=0 && car.wreckKind==="burned");
const ice = (v: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, v));
const dotVelocity = (car: Car): Point => ({ x: car.vx, z: car.vz });

export function ensureDachaCar() {
  const map = active();
  if (!map || tripCar()) return;
  const { park, angle } = map.drive;
  const car = createCar(park.x, park.z, 0x346d80, angle);
  car.episodeRole = "dacha";
}

export function dachaGoal() {
  const map = active();
  if (!map) return;
  const car = tripCar(),
    seated = !!car && car === w.player.car;
  return {
    ...map.goals[1],
    ...(seated ? map.drive.exit : (car ?? map.drive.park)),
    place: seated ? "Дорога на дачу" : "Машина у обочины",
    title: "Поездка на дачу",
    hint: car && unsafeCar(car) ? "Машина повреждена. Отойдите от огня; если поездка остановилась, воспользуйтесь журналом [J]." : seated
      ? "Езжайте по полосе к выезду: [W] газ, [A/D] руль, [Пробел] тормоз. Следите за перекрёстком."
      : "Подойдите к синей машине и сядьте за руль [E].",
  };
}

export function dachaPath() {
  const map = active();
  if (!map || !w.player.car || w.player.car !== tripCar()) return;
  const { park, exit } = map.drive;
  return [park, exit];
}

export function dachaPrompt() {
  if (!active() || w.episode?.driveImpact !== undefined) return "";
  const car = tripCar();
  if (!car) return "";
  if (unsafeCar(car)) return w.player.car===car ? "[E] ПОКИНУТЬ МАШИНУ" : "[J] МАШИНА НЕ НА ХОДУ";
  if (w.player.car === car)
    return "[WASD] ЕХАТЬ НА ДАЧУ · [ПРОБЕЛ] ТОРМОЗ · [E] ВЫЙТИ";
  return w.floor === 1 && !w.lift && dist(w.player, car) < 3.7
    ? "[E] СЕСТЬ В СВОЮ МАШИНУ"
    : "";
}

export function dachaInteract() {
  if (!active()) return false;
  if (w.episode?.driveImpact !== undefined) return true;
  const car = tripCar();
  if (!car) return false;
  if (w.player.car === car) {
    toggleCar();
    save();
    return true;
  }
  if (w.floor !== 1 || w.lift || w.player.car || dist(w.player, car) >= 3.7)
    return false;
  if (unsafeCar(car)) {
    notify("Машина не на ходу. Верните её на парковку через журнал [J].");
    return true;
  }
  Object.assign(w.player, {
    car,
    x: car.x,
    z: car.z,
    angle: car.angle,
    moving: false,
  });
  w.mouseDown = w.queuedShot = false;
  w.reloadTime = 0;
  sound(99, 0.42, 0.12, "sawtooth");
  notify("ЕДЕМ НА ДАЧУ · ДЕРЖИТЕСЬ СВОЕЙ ПОЛОСЫ");
  save();
  return true;
}

export function recoverDachaCar() {
  const map = active();
  if (!map || !w.episode || w.episode.driveImpact !== undefined) return;
  const old = tripCar(),
    van = crossCar();
  w.cars = w.cars.filter((c) => c !== old && c !== van);
  w.floor = 1;
  w.lift = 0;
  Object.assign(w.player, {
    car: null,
    x: map.drive.park.x + map.drive.road.z * 2.7,
    z: map.drive.park.z - map.drive.road.x * 2.7,
    moving: false,
  });
  for (const k in keys) keys[k] = false;
  ensureDachaCar();
  resumeGame();
  save();
  notify("Машина снова у обочины. Подойдите к двери [E].");
}

function startCrossing(plan: NonNullable<typeof episodeMap>["drive"]) {
  const { cross, junction } = plan;
  // A real van comes from the perpendicular road, in its own lane.
  const van = createCar(
    junction.x + cross.x * 10.8 - cross.z * 1.25,
    junction.z + cross.z * 10.8 + cross.x * 1.25,
    0xd4cabb,
    Math.atan2(-cross.x, -cross.z),
    "van",
  );
  van.episodeRole = "cross-traffic";
  van.speed = 5;
  return van;
}

function stop(car: Car) {
  car.speed = car.vx = car.vz = 0;
  car.braking = true;
}
// Shared impact state preserves the actual accident on save/reload.
export function registerDachaImpact(driver:Car, pedestrianRecovery=false){
  if (!active() || !w.episode || w.episode.driveImpact!==undefined ||
      driver.episodeRole!=="dacha" || !pedestrianRecovery && w.player.car!==driver) return;
  stop(driver);
  w.player.hp = Math.max(12, Math.min(w.player.hp, 43));
  w.damageFlash = 0.78;
  w.shake = 0.62;
  w.episode.driveImpact = w.elapsed;
  w.mouseDown = w.queuedShot = false;
  for (const k in keys) keys[k] = false;
  sound(73, 0.48, 0.22, "triangle");
  noise(0.38, 0.16);
  notify("АВАРИЯ · СЕВЕРОРЕЧЬЕ");
  save();
}
export function collideDachaVan(driver: Car, van: Car) {
  if (!active() || !w.episode || w.episode.driveImpact!==undefined || driver.episodeRole!=="dacha" || van.episodeRole!=="cross-traffic") return;
  const delta = { x: van.x - driver.x, z: van.z - driver.z };
  driver.panels ??= emptyPanels();
  van.panels ??= emptyPanels();
  driver.panels[impactPanel(driver.angle, delta.x, delta.z)] = 0.76;
  van.panels[impactPanel(van.angle, -delta.x, -delta.z)] = 0.67;
  driver.hp = Math.max(8, driver.hp * 0.48);
  van.hp = Math.max(10, van.hp * 0.57);
  stop(van);
  registerDachaImpact(driver);
}

// True freezes controls only once an actual moving vehicle contact happened.
export function updateDachaDrive(dt: number, after: (scripted:boolean) => void): boolean {
  const map = active();
  if (!map || !w.episode) return false;
  const driver = tripCar();
  if (w.episode.driveImpact !== undefined) {
    const van=crossCar();
    const scripted=!!van?.panels&&Object.values(van.panels).some(n=>n>=.67);
    if (w.elapsed - w.episode.driveImpact >= 0.68) after(scripted);
    return true;
  }
  if (!driver) return false;
  if (crashWreck(driver) && (w.player.car===driver || w.floor===1 && !w.lift && dist(w.player,driver)<6)) {
    registerDachaImpact(driver,true);
    return true;
  }
  const { drive } = map;
  const { road, cross, junction } = drive;
  let van = crossCar();
  const seated = w.player.car === driver && driver.hp > 0;
  const speeding = seated && Math.hypot(driver.vx, driver.vz) > 1.5;
  if (
    !van &&
    speeding &&
    approachCrossing(driver, dotVelocity(driver), drive)
  ) {
    van = startCrossing(drive);
    save();
    sound(340, 0.44, 0.07, "triangle");
  }
  if (!van) return false;
  const offset = projectDrive(van, junction, cross);
  if (offset < -30) {
    w.cars = w.cars.filter((c) => c !== van);
    return false;
  }
  const along = projectDrive(driver, van, road);
  const ahead =
    seated &&
    Math.abs(along) < 17 &&
    along * projectDrive(dotVelocity(driver), { x: 0, z: 0 }, road) < 0;
  const targetSpeed =
    ahead && offset > -4
      ? ice(
          Math.abs(projectDrive(van, driver, cross)) /
            ice(
              Math.abs(along) / Math.max(3, Math.abs(driver.speed)),
              0.34,
              2.1,
            ),
          5.4,
          16,
        )
      : 8.6;
  van.speed = ice(
    van.speed + ice(targetSpeed - van.speed, -12 * dt, 17 * dt),
    4,
    16,
  );
  van.vx = -cross.x * van.speed;
  van.vz = -cross.z * van.speed;
  van.x += van.vx * dt;
  van.z += van.vz * dt;
  van.wheel = (van.wheel ?? 0) + van.speed * dt * 2.5;
  if (speeding && roadCrashContact(driver, van)) {
    collideDachaVan(driver, van);
    return true;
  }
  return false;
}
