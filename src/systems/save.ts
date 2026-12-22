import { episodeMap } from "../engine/episodeLayout";
import { ruts } from "../engine/ruts";
import { resting, restoreHorde } from "./persistence";
import { damage } from "../engine/world";
import { route } from "../config/route";
import { excavated, expedition } from "../engine/region";
import { get, set } from "idb-keyval";
import { schema, type Snapshot } from "../config/save";
import { weapons } from "../config/weapons";
import { destroyed, generatedCars, collected } from "../engine/world";
import { notify } from "../systems/hud";
import { world } from "../engine/state";
export const slot = "ds.save.2";
let hasLocal = true;
export let saved: Snapshot | null = null;
try {
  const raw = localStorage.getItem(slot);
  const legacy = raw ? null : localStorage.getItem("ds.save.1");
  if (raw || legacy) {
    const data = JSON.parse(raw || legacy!);
    // Chunk prop IDs changed in v2. Keep the old slot untouched.
    if (legacy) {
      data.weapons.push(...weapons.slice(3).map((w) => [w.ammo, w.reserve]));
      data.destroyed = [];
      data.generated = [];
      data.cars = data.cars.filter(
        (_: unknown, i: number) => i === data.player.car || i === 0,
      );
      data.player.car = data.player.car > 0 ? 1 : data.player.car;
    }
    saved = schema.parse(data);
  }
  world.muted = localStorage.getItem("ds.mute") === "true";
  world.shadows = localStorage.getItem("ds.shadows") !== "false";
} catch {}
export function save() {
  if (world.player.hp <= 0 || world.survival) return;
  try {
    const text = JSON.stringify({
      version: 2,
      layout: 4,
      floor: world.floor,
      lift: world.lift,
      spawnTime: world.spawnTime,
      waypoints: route.map(({ x, z }) => ({ x, z })),
      expeditionWaypoints: expedition.map(({stops})=>stops),
      cuts: [...excavated],
      groundWetness: world.groundWetness,
      ruts: [...ruts].map(([key,depth])=>[key,Number(depth.toFixed(3))]),
      seen: world.seen,
      cache: world.cache,
      rawWater: world.rawWater,
      fish: world.fish,
      fuelStock: world.fuelStock,
      fires: world.fires,
      seed: world.seed,
      vitals: world.vitals,
      supplies: world.supplies,
      openDoors: [...world.openDoors],
      player: { ...world.player, car: world.cars.indexOf(world.player.car!) },
      cars: world.cars,
      choices: world.choices,
      episode: world.episode,
      officeMeters: world.episode && episodeMap?.office.meters,
      officeWaypoints: world.episode && episodeMap?.office.stops.map(({x,z})=>({x,z})),
      episodeWaypoints: world.episode && episodeMap?.goals.map(({x,z})=>({x,z})),
      journey: world.journey,
      ending: world.ending,
      weapons: weapons.map((w) => [w.ammo, w.reserve]),
      currentWeapon: world.currentWeapon,
      elapsed: world.elapsed,
      dayTime: world.dayTime,
      kills: world.kills,
      wave: world.wave,
      waveTime: world.waveTime,
      weatherIndex: world.front,
      weatherTime: world.weatherTime,
      generated: [...generatedCars],
      destroyed: [...destroyed],
      collected: [...collected],
      people: world.people,
      pet: world.pet,
      zombies: world.zombies,
      restingPacked: resting().map(z=>[
        Math.round(z.x*100)/100,Math.round(z.z*100)/100,Number(z.angle.toFixed(3)),z.hp,
        Number(z.step.toFixed(2)),z.type,Number(z.speed.toFixed(3)),z.radius,z.attack,z.dead,
        z.fallenAt===undefined?null:Number(z.fallenAt.toFixed(2)),!!z.settled,z.appearanceSeed??null,
      ]),
      damage: [...damage],
      drops: world.drops.filter((d) => !d.id),
    });
    let old: string|null=null;
    try {
      old=localStorage.getItem(slot);
      localStorage.setItem(slot, text);
      hasLocal=true;
    } catch { hasLocal=false; }
    const mirrored=hasLocal;
    void set(slot,text).then(()=>{
      // This write is already durable. Remove only the local revision that
      // failed to update; a newer successful autosave may have replaced it.
      if(!mirrored)
        try { if(localStorage.getItem(slot)===old)localStorage.removeItem(slot); } catch {}
    }).catch(()=>{if(!mirrored)notify("Сохранение недоступно");});
  } catch {
    notify("Сохранение недоступно");
  }
}
export function restore(s: Snapshot) {
  world.people = s.people;
  world.pet = s.pet;
  world.front = s.weatherIndex;
  world.groundWetness=s.groundWetness ?? ([1,4].includes(s.weatherIndex)? .55:0);
  world.floor = s.floor;
  world.lift = s.lift;
  world.spawnTime = s.spawnTime;
  ruts.clear();
  s.ruts.forEach(([key,depth])=>ruts.set(key,depth));
  s.cuts.forEach(([k, v]) => excavated.set(k, v));
  restoreHorde(s.restingPacked.length?s.restingPacked.map(([x,z,angle,hp,step,type,speed,radius,attack,dead,fallenAt,settled,appearanceSeed])=>({
    x,z,angle,hp,step,type,speed,radius,attack,dead,fallenAt:fallenAt??undefined,settled,appearanceSeed:appearanceSeed??undefined,kx:0,kz:0,flash:0,
  })):s.resting);
  world.journey=s.journey;
  world.episode=s.episode;
  s.damage.forEach(([id, hp]) => damage.set(id, hp));
  world.seen = s.seen;
  world.cache = s.cache;
  world.rawWater = s.rawWater;
  world.fish = s.fish;
  world.fuelStock = s.fuelStock;
  world.fires = s.fires;
  world.openDoors = new Set(s.openDoors);
  world.vitals = s.vitals;
  world.supplies = s.supplies;
  world.seed = s.seed;
  world.cars = s.cars;
  world.player = {
    ...s.player,
    car: world.cars[s.player.car] || null,
    invincible: 2,
  };
  ({
    choices: world.choices,
    ending: world.ending,
    currentWeapon: world.currentWeapon,
    elapsed: world.elapsed,
    dayTime: world.dayTime,
    kills: world.kills,
    wave: world.wave,
    waveTime: world.waveTime,
    weatherIndex: world.weatherIndex,
    weatherTime: world.weatherTime,
    zombies: world.zombies,
    drops: world.drops,
  } = s);
  s.weapons.forEach(([a, r], i) => {
    weapons[i].ammo = a;
    weapons[i].reserve = r ?? Infinity;
  });
  s.generated.forEach((k) => generatedCars.add(k));
  s.destroyed.forEach((k) => destroyed.add(k));
  s.collected.forEach((k) => collected.add(k));
}
export async function recover() {
  if(saved)return;
  try {
    const text=await get<string>(slot);
    if(text){saved=schema.parse(JSON.parse(text));hasLocal=false;}
  } catch {}
}
export async function exportSave() {
  try {
    const text = (!hasLocal ? await get<string>(slot) : localStorage.getItem(slot)) || JSON.stringify(saved);
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([text], { type: "application/json" }),
    );
    link.download = "Dead-Signal.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  } catch {
    alert("Сохранение недоступно");
  }
}
export function importSave() {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = ".json";
  input.onchange = async () => {
    const file = input.files?.[0];
    if (!file) return;
    try {
      if (file.size > 5000000) throw Error();
      const text = JSON.stringify(schema.parse(JSON.parse(await file.text())));
      const old = localStorage.getItem(slot);
      if (old) localStorage.setItem(slot + ".backup", old);
      localStorage.setItem(slot, text);
      await set(slot, text).catch(() => {});
      location.reload();
    } catch {
      alert("Не удалось прочитать сохранение. Проверьте формат файла.");
    }
  };
  input.click();
}
