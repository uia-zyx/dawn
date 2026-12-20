import { terrain, elevation } from "../engine/region";
import { sun, ambient, scene } from "../engine/render";
import type { Point } from "../engine/types";
import { weatherTypes } from "../config/weather";
import { rand, clamp } from "../engine/math";
import { sound, noise } from "../systems/audio";
import { notify } from "../systems/hud";
import { world } from "../engine/state";
export const weatherParticles: (Point & { y: number })[] = [];

for (let i = 0; i < 650; i++) {
  weatherParticles.push({
    x: rand(-27, 27),
    y: rand(0, 19),
    z: rand(-25, 25),
  });
}

export function changeWeather(index: number) {
  world.front = world.weatherIndex = index;
  world.weatherTime = rand(45, 95);

  notify("ПОГОДА: " + weatherTypes[index].name);
}

export function updateWeather(dt: number) {
  world.weatherTime -= dt;

  if (world.weatherTime <= 0) {
    changeWeather(Math.floor(Math.random() * weatherTypes.length));
  }

  world.dayTime = (world.dayTime + dt * 0.065) % 24;

  world.flash = Math.max(0, world.flash - dt);
  const p = world.player,
    t = terrain(p.x, p.z),
    height = elevation(p.x, p.z);
  const localFog =
    t.wet && (world.dayTime < 10 || world.dayTime > 16 || t.edge < 6);
  world.air = Math.round(
    9 +
      6 * Math.cos(((world.dayTime - 14) * Math.PI) / 12) -
      height * 1.35 -
      (world.front === 2 ? 14 : 0),
  );
  world.weatherIndex =
    height > 10 || (world.air <= 0 && [1, 4].includes(world.front))
      ? 2
      : localFog && world.front === 0
        ? 3
        : world.front;
  const weather = weatherTypes[world.weatherIndex];

  const daylight = clamp(
    Math.sin(((world.dayTime - 6) / 24) * Math.PI * 2) * 1.4,
    0.08,
    1,
  );

  world.lightning = Math.max(0, world.lightning - dt * 4);

  if (world.weatherIndex === 4 && Math.random() < dt * 0.1) {
    world.lightning = 1;

    noise(0.95, 0.18);
    sound(65, 0.65, 0.1, "sawtooth");
  }

  ambient.intensity =
    0.28 + daylight * weather.light * 0.54 + world.lightning * 2;

  sun.intensity = daylight * weather.light * 0.82 + world.lightning * 3;

  sun.position.set(
    world.player.x + Math.cos((world.dayTime / 24) * Math.PI * 2) * 35,
    24,
    world.player.z - 18,
  );

  sun.direction.set(world.player.x - sun.position.x, -24, 18).normalize();
  scene.fogColor.set(
    (weather.color >> 16) / 255,
    ((weather.color >> 8) & 255) / 255,
    (weather.color & 255) / 255,
  );
  scene.fogColor.scaleInPlace(0.12 + daylight * 0.88 + world.lightning * 0.6);
  scene.clearColor.set(scene.fogColor.r, scene.fogColor.g, scene.fogColor.b, 1);
  scene.fogDensity +=
    (Math.max(weather.fog, localFog ? 0.025 : 0) - scene.fogDensity) *
    Math.min(1, dt * 1.8);

  if (
    world.weatherIndex === 1 ||
    world.weatherIndex === 2 ||
    world.weatherIndex === 4
  ) {
    const snow = world.weatherIndex === 2;

    for (let p of weatherParticles) {
      p.y -= dt * (snow ? 2.7 : 20);
      p.x +=
        dt * ((snow ? 0.7 : 3.5) + Math.sin(world.elapsed * 0.47 + p.y * 0.35));

      if (p.y < 0) {
        p.y = rand(15, 20);
        p.x = rand(-27, 27);
        p.z = rand(-25, 25);
      }

      if (p.x > 27) p.x = -27;
    }
  }
}

// Модели Voxel Art
