import { resting, restoreHorde } from "./persistence";
import { damage } from "../engine/world";
import { route } from "../config/route";
import { excavated } from "../engine/region";
import { get, set } from "idb-keyval";
import { schema, type Snapshot } from "../config/save";
import { weapons } from "../config/weapons";
import { destroyed, generatedCars, collected } from "../engine/world";
import { notify } from "../systems/hud";
import { world } from "../engine/state";
export const slot = "ds.save.2";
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
      cuts: [...excavated],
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
      zombies: world.zombies,
      resting: resting(),
      damage: [...damage],
      drops: world.drops.filter((d) => !d.id),
    });
    void set(slot, text).catch(() => {});
    localStorage.setItem(slot, text);
  } catch {
    notify("Сохранение недоступно");
  }
}
export function restore(s: Snapshot) {
  world.people = s.people;
  world.front = s.weatherIndex;
  world.floor = s.floor;
  world.lift = s.lift;
  world.spawnTime = s.spawnTime;
  s.cuts.forEach(([k, v]) => excavated.set(k, v));
  restoreHorde(s.resting);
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
  if (saved) return;
  try {
    const text = await get<string>(slot);
    if (text) saved = schema.parse(JSON.parse(text));
  } catch {}
}
export function exportSave() {
  try {
    const text = localStorage.getItem(slot) || JSON.stringify(saved);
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
