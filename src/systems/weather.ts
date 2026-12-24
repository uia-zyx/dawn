import {settledWeather,coldFrontTarget,weatherAir,weatherFogScale} from "../config/weatherState";
import {qualityProfiles} from "../config/qualityProfiles";
import { blendRainFilm } from "../config/rainSurface";
import { terrain, elevation } from "../engine/region";
import { isMountain, localPrecipitation } from "../engine/biomes";
import { scene } from "../engine/render";
import type { Point } from "../engine/types";
import { gameplayFogDensity,weatherTypes } from "../config/weather";
import { blendFog } from "../config/polish";
import { rand } from "../engine/math";
import { thunder } from "../systems/audio";
import { notify } from "../systems/hud";
import { world } from "../engine/state";
import { sky,setSkyFogColor } from "../engine/skyState";
export { sky } from "../engine/skyState";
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

function publishWeatherFog(){
  const scale=weatherFogScale(world.dayTime,world.lightning);
  const fog=setSkyFogColor(sky.rgb[0]*scale,sky.rgb[1]*scale,sky.rgb[2]*scale);
  scene.fogColor.set(...fog);scene.clearColor.set(...fog,1);
}
export function initializeWeatherView() {
  const {x,z}=world.player,ground=terrain(x,z),height=elevation(x,z);
  const localFog=ground.wet&&(world.dayTime<10||world.dayTime>16||ground.edge<6);
  const initial=settledWeather(world.front,isMountain(height,ground.cold,ground.snowline),world.dayTime,height,ground.cold,localFog);
  world.weatherIndex=initial.index;
  world.air=initial.air;
  world.lightning=0;
  scene.fogDensity=gameplayFogDensity(world.front,world.weatherIndex);
  sky.light=initial.light;
  sky.storm=initial.storm;
  sky.cold=initial.cold;
  sky.rain=initial.rain;
  sky.snow=initial.snow;
  sky.wetness=world.groundWetness;
  sky.rgb=initial.rgb;
  publishWeatherFog();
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
  sky.cold += (coldFrontTarget(mountain,world.front) - sky.cold) * (1 - Math.exp(-dt / 12));
  world.air=weatherAir(world.dayTime,height,sky.cold,t.cold);
  world.weatherIndex = localPrecipitation(world.front, mountain, world.air, localFog);
  const weather = weatherTypes[world.weatherIndex];
  const blend = 1 - Math.exp(-dt / 8);
  sky.light += (weather.light - sky.light) * blend;
  sky.storm += (Number(world.weatherIndex === 4) - sky.storm) * blend;
  sky.rain +=
    (Number(world.weatherIndex === 1 || world.weatherIndex === 4) - sky.rain) *
    blend;
  sky.snow = mountain ? sky.snow + (Number(world.weatherIndex === 2) - sky.snow) * blend : 0;
  sky.wetness = blendRainFilm(sky.wetness, sky.rain, dt);
  [16, 8, 0].forEach(
    (shift, i) =>
      (sky.rgb[i] +=
        (((weather.color >> shift) & 255) / 255 - sky.rgb[i]) * blend),
  );

  world.lightning = Math.max(0, world.lightning - dt * 4);

  if (sky.storm > 0.55 && Math.random() < dt * 0.1) {
    world.lightning = 1;

    thunder();
  }

  publishWeatherFog();
  scene.fogDensity = blendFog(
    scene.fogDensity,
    gameplayFogDensity(world.front,world.weatherIndex),
    dt,
    qualityProfiles.fog,
  );

  {
    const count=Math.max(0,Math.min(weatherParticles.length,Math.ceil(sky.snow*weatherParticles.length-.5)));
    for (let i = 0; i < count; i++) {
      const p = weatherParticles[i];
      p.y -= dt * 2.7;
      p.x +=
        dt * (0.7 + Math.sin(world.elapsed * 0.47 + p.y * 0.35));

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
