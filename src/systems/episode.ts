import {
  episodeActive,
  episodeComplete,
  episodeTitle,
  peaceful,
} from "../config/episode";
import {
  actorStart,
  episodeMap,
  type EpisodeActor,
} from "../engine/episodeLayout";
import { world as w } from "../engine/state";
import { chunks, resetWorldChunks, updateWorld } from "../engine/world";
import { updateCamera } from "../engine/camera";
import { show } from "../ui/store";
import { playFilm } from "../engine/cinema";
import { moveEntity } from "../engine/collision";
import { route } from "../config/route";
import { atBuilding } from "../engine/region";
import { dist } from "../engine/math";
import { save } from "./save";
import { createCar } from "./vehicles";
import { notify } from "./hud";
import { resumeGame } from "./session";
import { meet } from "./survivors";
import { initializeWeatherView } from "./weather";
import type { Point, Survivor } from "../engine/types";

export const introControlled = () => episodeActive(w.episode);
export const disarmed = () =>
  episodeActive(w.episode) && (w.episode?.step ?? 6) < 5;
export const introGoal = () =>
  introControlled() ? episodeMap?.goals[w.episode!.step] : undefined;
export const insideCamp = (p: Point) =>
  !!episodeMap &&
  Math.abs(p.x - episodeMap.center.x) < 26.9 &&
  Math.abs(p.z - episodeMap.center.z) < 24.9;
export const scriptActor = (id: number) =>
  episodeMap?.city.find((a) => a.id === id) ??
  episodeMap?.camp.find((a) => a.id === id);
export const isScriptActor = (s: Survivor) =>
  s.id >= actorStart && s.id < actorStart + 1000;
const actors = () =>
  peaceful(w.episode) ? episodeMap?.city : episodeMap?.camp;

export function placeEpisodePlayer() {
  if (!episodeMap) return;
  w.player.x = episodeMap.home.x;
  w.player.z = episodeMap.home.z;
  w.player.angle = Math.PI;
  w.dayTime = 8.05;
  w.player.invincible = 0;
  placeEpisodePeople();
  for (const [i, p] of episodeMap.cars.entries())
    createCar(
      p.x,
      p.z,
      [0x86867a, 0x346d80, 0xa35d49, 0x577555][i % 4],
      i % 2 ? 0.1 : -0.09,
    );
}
export function placeEpisodePeople() {
  if (!introControlled()) return;
  for (const a of actors() ?? [])
    if (!w.people.some((p) => p.id === a.id))
      w.people.push({
        id: a.id,
        x: a.x,
        z: a.z,
        angle: 0,
        hp: 100,
        step: 0,
        moving: false,
        hostile: false,
        follow: false,
        cooldown: 0,
      });
}
export function updateEpisodePeople(dt: number) {
  if (!introControlled()) return;
  const cast = actors() ?? [];
  for (const s of w.people) {
    if (!isScriptActor(s) || dist(s, w.player) > 36) continue;
    const a = cast.find((p) => p.id === s.id);
    s.moving = false;
    if (!a?.walk) continue;
    const next =
      Math.floor((w.elapsed + (a.id % 9) * 1.3) / 10) % 2 ? a.walk : a;
    if (dist(s, next) < 0.45) continue;
    const dx = next.x - s.x,
      dz = next.z - s.z,
      d = Math.hypot(dx, dz);
    const x = s.x,
      z = s.z;
    s.angle = Math.atan2(dx, dz);
    moveEntity(s, (dx / d) * dt * 1.05, (dz / d) * dt * 1.05, 0.34, 1);
    s.moving = Math.hypot(s.x - x, s.z - z) > 0.002;
    if (s.moving) s.step += dt * 8;
  }
}
function seededThreats() {
  if (!episodeMap) return;
  for (const [i, p] of episodeMap.infected.entries()) {
    if (i > 0 && insideCamp(p)) continue;
    w.zombies.push({
      ...p,
      angle: i * 0.8,
      hp: 60,
      step: i,
      flash: 0,
      speed: i === 0 ? 0.85 : 1.55,
      type: "normal",
      radius: 0.39,
      attack: 0.8,
      kx: 0,
      kz: 0,
      dead: false,
      settled: true,
    });
  }
}
function arriveInCamp() {
  if (!episodeMap || !w.episode) return;
  w.episode.step = 2;
  w.dayTime = 8.85;
  w.weatherIndex = w.front = 0;
  w.weatherTime = 400;
  w.player.car = null;
  w.player.hp = 82;
  w.player.invincible = 3;
  w.player.angle = 0;
  w.player.moving = false;
  w.player.meds = 1;
  w.floor = 1;
  w.lift = 0;
  w.player.x = episodeMap.refuge.x;
  w.player.z = episodeMap.refuge.z;
  w.people = w.people.filter((s) => !isScriptActor(s));
  placeEpisodePeople();
  seededThreats();
  // One camp utility vehicle and a usable escape car, placed off the path.
  const camp = episodeMap.center;
  createCar(camp.x + 7, camp.z - 20, 0x6a6854, -0.14, "van");
  const stop = route[0];
  const reserve = createCar(stop.x + 3, stop.z + 12, 0xcf4035, 0);
  reserve.fuel = 58;
  resetWorldChunks();
  updateWorld();
  updateCamera(0, true);
  initializeWeatherView();
  resumeGame();
  save();
  notify("ДВА МЕСЯЦА СПУСТЯ · ЛАГЕРЬ «СОСНЫ»");
}
export function enterEpisodeJournal() {
  const g = introGoal();
  if (!g) return false;
  w.state = "reading";
  show(episodeTitle, g.title + "\n\n" + g.hint + "\n\nЦель: " + g.place, [
    ["Вернуться", resumeGame],
  ]);
  return true;
}
export function episodeContact() {
  const g = introGoal(),
    e = w.episode;
  if (!g || !e) return false;
  const stage = e.step;
  if (
    w.floor !== 1 ||
    w.lift ||
    w.player.car ||
    dist(w.player, g) > 2.8 ||
    (stage === 0 && atBuilding(w.player) !== atBuilding(g))
  ) {
    notify("Подойдите пешком к цели · " + Math.ceil(dist(w.player, g)) + " м");
    return true;
  }
  w.state = "reading";
  show(g.title, g.line, [
    [
      g.action,
      () => {
        if (stage === 1) {
          playFilm(30, arriveInCamp);
          return;
        }
        e.step = Math.min(episodeComplete, stage + 1);
        if (stage === 0) {
          w.dayTime = 17.53;
        } else if (stage === 3) {
          for (const chunk of chunks.values()) {
            const gate = chunk.objects.find((p) => p.type === "storyHatch");
            if (gate) {
              w.openDoors.add(gate.id);
              chunk.dirty = true;
            }
          }
        } else if (stage === 4) {
          w.player.invincible = Math.max(w.player.invincible, 3);
        } else if (stage === 5) {
          meet();
          notify("ЭПИЗОД 1 ЗАВЕРШЁН · ДОРОГА К АВТОБУСУ");
        }
        resumeGame();
        save();
      },
    ],
    ["Осмотреться", resumeGame],
  ]);
  return true;
}

export function talkEpisode(a: EpisodeActor) {
  w.state = "reading";
  show(a.name, a.line, [["Продолжить", resumeGame]]);
}
