import { terrain, elevation } from "../engine/region";
import { isMountain, localPrecipitation } from "../engine/biomes";
import { sun, ambient, scene } from "../engine/render";
import type { Point } from "../engine/types";
import { weatherTypes } from "../config/weather";
import { blendFog } from "../config/polish";
import { rand, clamp } from "../engine/math";
import { sound, noise } from "../systems/audio";
import { notify } from "../systems/hud";
import { world } from "../engine/state";
export const sky = {
  light: 1,
  rgb: [0.57, 0.75, 0.83],
  rain: 0,
  snow: 0,
  storm: 0,
  cold: 0,
};
export const weatherParticles: (Point & { y: number })[] = [];

for (let i = 0; i < 650; i++) {
  weatherParticles.push({
    x: rand(-27, 27),
    y: rand(0, 19),
    z: rand(-25, 25),
  });
}

export function snowAt(x: number, z: number, ground = terrain(x, z)) {
  return isMountain(elevation(x, z), ground.cold,ground.snowline);
}

function activeWeather() {
  const { x, z } = world.player;
  const t = terrain(x, z);
  const localFog =
    t.wet && (world.dayTime < 10 || world.dayTime > 16 || t.edge < 6);
  return localPrecipitation(world.front, snowAt(x, z, t), world.air, localFog);
}

export function initializeWeatherView() {
  world.weatherIndex = activeWeather();
  const front=weatherTypes[world.weatherIndex] ?? weatherTypes[0];
  scene.fogDensity=front.fog;
  sky.rain=Number(world.weatherIndex===1||world.weatherIndex===4);
  sky.snow=Number(world.weatherIndex===2);
  sky.rgb=[(front.color>>16&255)/255,(front.color>>8&255)/255,(front.color&255)/255];
  scene.fogColor.set(sky.rgb[0],sky.rgb[1],sky.rgb[2]);
  scene.clearColor.set(sky.rgb[0],sky.rgb[1],sky.rgb[2],1);
}
export function changeWeather(index: number) {
  world.front = index;
  world.weatherIndex = activeWeather();
  if (world.weatherIndex !== 2 && !snowAt(world.player.x, world.player.z)) sky.snow = 0;
  world.weatherTime = rand(240, 480);

  notify("ПОГОДА: " + weatherTypes[world.weatherIndex].name);
}

export function cycleWeather() {
  let front = (world.front + 1) % weatherTypes.length;
  if (front === 2 && !snowAt(world.player.x, world.player.z)) front = 3;
  changeWeather(front);
}

export function updateWeather(dt: number) {
  world.weatherTime -= dt;

  if (world.weatherTime <= 0) {
    changeWeather(Math.floor(Math.random() * weatherTypes.length));
  }

  world.dayTime = (world.dayTime + dt / 150) % 24;

  world.flash = Math.max(0, world.flash - dt);
  const p = world.player,
    t = terrain(p.x, p.z),
    height = elevation(p.x, p.z);
  const localFog =
    t.wet && (world.dayTime < 10 || world.dayTime > 16 || t.edge < 6);
  const mountain = isMountain(height, t.cold,t.snowline);
  sky.cold += (Number(mountain && world.front === 2) - sky.cold) * (1 - Math.exp(-dt / 12));
  world.air = Math.round(
    9 +
      6 * Math.cos(((world.dayTime - 14) * Math.PI) / 12) -
      Math.max(0,height) * .075 -
      sky.cold * 14 - t.cold*12,
  );
  world.weatherIndex = localPrecipitation(world.front, mountain, world.air, localFog);
  const weather = weatherTypes[world.weatherIndex];
  const blend = 1 - Math.exp(-dt / 8);
  sky.light += (weather.light - sky.light) * blend;
  sky.storm += (Number(world.weatherIndex === 4) - sky.storm) * blend;
  sky.rain +=
    (Number(world.weatherIndex === 1 || world.weatherIndex === 4) - sky.rain) *
    blend;
  sky.snow = mountain ? sky.snow + (Number(world.weatherIndex === 2) - sky.snow) * blend : 0;
  const rgb = [16, 8, 0].map(
    (shift, i) =>
      (sky.rgb[i] +=
        (((weather.color >> shift) & 255) / 255 - sky.rgb[i]) * blend),
  );

  const daylight = clamp(
    Math.sin(((world.dayTime - 6) / 24) * Math.PI * 2) * 1.4,
    0.08,
    1,
  );

  world.lightning = Math.max(0, world.lightning - dt * 4);

  if (sky.storm > 0.55 && Math.random() < dt * 0.1) {
    world.lightning = 1;

    noise(0.95, 0.18);
    sound(65, 0.65, 0.1, "sawtooth");
  }

  ambient.intensity = 0.28 + daylight * sky.light * 0.54 + world.lightning * 2;

  sun.intensity = daylight * sky.light * 0.82 + world.lightning * 3;

  sun.position.set(
    world.player.x + Math.cos((world.dayTime / 24) * Math.PI * 2) * 35,
    height+24,
    world.player.z - 18,
  );

  sun.direction.set(world.player.x - sun.position.x, -24, 18).normalize();
  scene.fogColor.set(rgb[0], rgb[1], rgb[2]);
  scene.fogColor.scaleInPlace(0.12 + daylight * 0.88 + world.lightning * 0.6);
  scene.clearColor.set(scene.fogColor.r, scene.fogColor.g, scene.fogColor.b, 1);
  scene.fogDensity = blendFog(
    scene.fogDensity,
    Math.max(weather.fog, localFog ? 0.022 : 0),
    dt,
  );

  {
    for (let i = 0; i < weatherParticles.length; i++) {
      const ratio = (i + 0.5) / weatherParticles.length,
        snow = ratio < sky.snow;
      if (!snow && ratio < 1 - sky.rain) continue;
      const p = weatherParticles[i];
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
