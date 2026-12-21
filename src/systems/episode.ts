import { createElement } from "react";
import { officeStops } from "../config/office";
import { officeArrow } from "../engine/officeLayout";
import { OfficeTerminal } from "../ui/OfficeTerminal";
import { skippedKey } from "./fieldProgress";
import { openFieldRadio } from "./fieldTasks";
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
import {
  chunks,
  collected,
  resetWorldChunks,
  updateWorld,
} from "../engine/world";
import { updateCamera } from "../engine/camera";
import { show, type Action } from "../ui/store";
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
export const officeIndex = () =>
  Math.min(w.episode?.office ?? 0, officeStops.length - 1);
export const activeOfficePoint = () =>
  w.episode?.step === 0 ? episodeMap?.office.stops[officeIndex()] : undefined;
export const introGoal = () => {
  if (!introControlled() || !episodeMap) return;
  return activeOfficePoint() ?? episodeMap.goals[w.episode!.step];
};
export function openingRoadPath() {
  const e = w.episode;
  return e?.step === 0
    ? activeOfficePoint()?.path
    : e?.step === 1
      ? episodeMap?.office.returnPath
      : undefined;
}
export function openingRoadArrow() {
  const target = introGoal(),
    path = openingRoadPath();
  return target && path?.length
    ? officeArrow(path, w.player, target)
    : undefined;
}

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
  const office = w.episode?.step === 0;
  const progress = office
    ? "Смена: поручение " +
      (officeIndex() + 1) +
      " из " +
      officeStops.length +
      "\nНа мини-карте голубая метка ведёт по дороге, жёлтая показывает место задачи.\n\n"
    : "";
  const actions:Action[]=[["Вернуться", resumeGame]];
  if(office)actions.push(["Пропустить задание",()=>confirmOfficeSkip(officeIndex(),enterEpisodeJournal)]);
  show(
    episodeTitle,
    progress + g.title + "\n\n" + g.hint + "\n\nЦель: " + g.place +
      (w.episode?.step===5 ? "\nНастройку радио можно пропустить после осмотра машины." : ""),
    actions,
  );
  return true;
}
function confirmOfficeSkip(index:number,back:()=>void) {
  show("Пропустить поручение?",
    "В журнале будет отмечен пропуск только этого поручения. Сюжет и остальные задания не меняются.",
    [["Вернуться к поручению",back],["Подтвердить пропуск",()=>finishOffice(index,true)]]);
}
function finishOffice(index:number,skip:boolean) {
  const e=w.episode;
  if (!e || e.step !== 0 || officeIndex() !== index) return;
  if (skip) collected.add(skippedKey("office:" + index));
  e.sheet = 0;
  e.office = index + 1;
  if (e.office === officeStops.length) {
    e.step = 1;
    w.dayTime = Math.max(17.53, w.dayTime);
  }
  save();
  const station=officeStops[index];
  show(station.name,skip ? "Поручение пропущено. Следующая цель отмечена в журнале." : station.debrief,
    [["Продолжить", resumeGame]]);
}
function openOfficeDesk() {
  const e = w.episode;
  if (!e || e.step !== 0) return;
  const index = officeIndex(), station = officeStops[index];
  const round = Math.min(e.sheet ?? 0, station.actions.length - 1);
  w.state = "reading";
  show(
    station.name,
    station.hint,
    [
      ["Выйти из терминала", resumeGame],
      ["Пропустить задание",()=>confirmOfficeSkip(index,openOfficeDesk)],
    ],
    false,
    createElement(OfficeTerminal, {
      stop: index,
      round,
      advance: () => {
        if (round + 1 < station.actions.length) {
          e.sheet = round + 1;
          save();
          openOfficeDesk();
          return;
        }
        finishOffice(index,false);
      },
    }),
  );
}
function finishOpening() {
  if (!w.episode) return;
  w.episode.step = episodeComplete;
  meet();
  resumeGame();
  save();
  notify("ЭПИЗОД 1 ЗАВЕРШЁН · ДОРОГА К АВТОБУСУ");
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
    (stage === 0 &&
      activeOfficePoint()?.interior &&
      atBuilding(w.player) !== atBuilding(g))
  ) {
    notify("Подойдите пешком к цели · " + Math.ceil(dist(w.player, g)) + " м");
    return true;
  }
  if (stage === 0) {
    openOfficeDesk();
    return true;
  }
  if (stage === 5) {
    w.state = "reading";
    show(g.title, g.line, [
      [
        "Настроить приёмник",
        () =>
          openFieldRadio(
            {
              title: "Аварийная рация",
              frequency: 876,
              clue: "На карточке Анны: «Автобус. 87,6 МГц. Опознавательный знак: два коротких сигнала». Настройте канал вручную.",
              reply: {
                prompt: "Какой знак указала Анна?",
                options: ["Один длинный", "Два коротких", "Три длинных"],
                answer: 1,
              },
            },
            finishOpening,
            resumeGame,
            () => {
              collected.add(skippedKey("opening:emergency-radio"));
              finishOpening();
            },
          ),
      ],
      ["Осмотреться", resumeGame],
    ]);
    return true;
  }
  w.state = "reading";
  if (stage === 3 && !e.campCheck) {
    show(
      "Книга выхода",
      g.line +
        "\n\nУ дежурного три бирки. Главный выезд опечатан, карантинная дверь заперта изнутри. Какой ключ нужен для тропы за южным забором?",
      [
        [
          "Ключ А · главный выезд",
          () => {
            notify("Выезд опечатан");
            episodeContact();
          },
        ],
        [
          "Ключ Б · южная калитка",
          () => {
            e.campCheck = true;
            save();
            episodeContact();
          },
        ],
        [
          "Ключ В · карантинный блок",
          () => {
            notify("Этот ключ не от ограды");
            episodeContact();
          },
        ],
      ],
    );
    return true;
  }
  show(g.title, g.line, [
    [
      g.action,
      () => {
        if (stage === 1) {
          playFilm(30, arriveInCamp);
          return;
        }
        e.step = Math.min(episodeComplete, stage + 1);
        if (stage === 3) {
          for (const chunk of chunks.values()) {
            const gate = chunk.objects.find((p) => p.type === "storyHatch");
            if (gate) {
              w.openDoors.add(gate.id);
              chunk.dirty = true;
            }
          }
        } else if (stage === 4) {
          w.player.invincible = Math.max(w.player.invincible, 3);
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
