import { dachaGoal, dachaPath, dachaContactHint, ensureDachaCar, recoverDachaCar, updateDachaDrive } from "./dachaDrive";
import { meetStoryPet,petJournalActions } from "./petStory";
import { leavingCamp } from "../config/petStory";
import { activateCampBasin } from "../engine/region";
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
import { queueScene, playQueuedScene } from "./scenePersistence";
import { moveEntity, obstacleAt, vehicleObstacleAt } from "../engine/collision";
import { route } from "../config/route";
import { atBuilding, shore } from "../engine/region";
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
export const morningTask = () =>
  w.episode?.step === 0 && w.episode.morning === false && officeIndex() === 0;
export const activeOfficePoint = () =>
  w.episode?.step === 0 && !morningTask()
    ? episodeMap?.office.stops[officeIndex()]
    : undefined;
const doorstep = () => {
  const door = episodeMap!.goals[1];
  return {
    ...door,
    x: episodeMap!.home.x,
    z: episodeMap!.home.z + 5.5,
    place: "У подъезда",
    title: "Утренняя сводка",
    hint: "Откройте дверь [E], выйдите из дома и проверьте лист дежурного [Q].",
    line: "В кармане папки первая сводка дня. Дежурный пишет: «Не горит лампа у подъезда. Заявка 12. Код дворового шкафа DV-17». Сверьте номер заявки перед отправкой.",
  };
};
export const introGoal = () => {
  if (!introControlled() || !episodeMap) return;
  return morningTask() ? doorstep() : activeOfficePoint() ?? dachaGoal() ?? episodeMap.goals[w.episode!.step];
};
export function openingRoadPath() {
  const e = w.episode;
  return morningTask() ? undefined : e?.step === 0
    ? activeOfficePoint()?.path
    : e?.step === 1
      ? dachaPath()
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
    const fire=w.cars.find(c=>(c.fire??0)>0&&dist(c,s)<5.4);
    if(fire){
      const dx=s.x-fire.x,dz=s.z-fire.z,d=Math.hypot(dx,dz)||1;
      const x=s.x,z=s.z;
      s.angle=Math.atan2(dx,dz);
      moveEntity(s, dx/d*dt*2.7,dz/d*dt*2.7,.34,1);
      s.moving=Math.hypot(s.x-x,s.z-z)>0.002;
      if(s.moving)s.step+=dt*13;
      continue;
    }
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
function arriveInCamp(sceneId:31|32) {
  if (!episodeMap || !w.episode) return;
  w.episode.step = 2;
  delete w.episode.driveImpact;
  w.damageFlash = 0;
  w.shake = 0;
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
  activateCampBasin();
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
  queueScene(sceneId);
  save();
  notify("ДВА МЕСЯЦА СПУСТЯ · ЛАГЕРЬ «СОСНЫ»");
}
export function updateEpisodeDrive(dt:number) {
  return updateDachaDrive(dt,(scripted)=>{
    const sceneId=scripted?31:32;
    arriveInCamp(sceneId);
    playQueuedScene(sceneId,resumeGame);
  });
}
// Short local walks stay playable; rides compress only the long city links.
const MIN_COMMUTE = 55;
export const canTakeCommute = () => {
  if (!w.episode || w.episode.step > 1 || morningTask() ||
      w.floor !== 1 || w.lift || w.player.car) return false;
  const g = introGoal();
  return !!g && dist(w.player, g) > MIN_COMMUTE;
};
const rideLabel = "Доехать на служебном автобусе";
function takeCommute() {
  const g = introGoal();
  if (!canTakeCommute() || !g) return;
  const original = {x:w.player.x,z:w.player.z};
  const building = activeOfficePoint()?.interior && atBuilding(g);
  const from = openingRoadPath()?.slice(0, -1).reverse().find(p => dist(p,g) > 4);
  const angle = building ? 0 : from ? Math.atan2(from.x - g.x, from.z - g.z) : 0;
  let arrived = false;
  // Stop just outside the frontage, not inside the office, at the objective
  // itself, in a prop or in a car. Probe alternate curb locations on overlap.
  for (const range of [8.5, 11, 14, 17]) {
    for (const turn of building ? [0, -.2, .2, -.4, .4] : [0, -.55, .55, -1.1, 1.1, Math.PI]) {
      const x=g.x + Math.sin(angle + turn)*range, z=g.z + Math.cos(angle + turn)*range;
      if (atBuilding({x,z}, .6) || shore(x,z) < 1.1) continue;
      Object.assign(w.player,{x,z});
      updateWorld();
      if (obstacleAt(x,z,.65) || vehicleObstacleAt(x,z,.75)) continue;
      arrived = true;
      break;
    }
    if (arrived) break;
  }
  if (!arrived) {
    Object.assign(w.player, original);
    updateWorld();
    resumeGame();
    return notify("У остановки нет свободного места · пройдите пешком");
  }
  w.player.moving = false;
  w.footSink = 0;
  w.dayTime = Math.min(23.95, w.dayTime + Math.max(.03, dist(original,g) / 14000));
  updateCamera(0, true);
  resumeGame();
  save();
  notify("АВТОБУС · от остановки пройдите пешком до метки [Q]");
}
function commuteActions(): Action[] {
  return canTakeCommute() ? [[rideLabel,takeCommute]] : [];
}
export function enterEpisodeJournal() {
  const g = introGoal();
  if (!g) return false;
  w.state = "reading";
  const office = w.episode?.step === 0;
  const progress = office && !morningTask()
    ? "Смена: поручение " +
      (officeIndex() + 1) +
      " из " +
      officeStops.length +
      "\nНа мини-карте голубая линия ведёт по дороге, тонкий круг отмечает район задачи.\n\n"
    : "";
  const actions:Action[]=[["Вернуться", resumeGame], ...commuteActions(), ...petJournalActions(enterEpisodeJournal)];
  if (w.episode?.step===1 && w.episode.driveImpact===undefined) actions.push([
    "Продолжить сюжет после аварии",()=>show("Пропустить поездку?",
      "Поездка завершится аварией. Вы очнётесь в лагере через два месяца. Рабочие поручения сохранятся.",
      [["Вернуться к журналу",enterEpisodeJournal],["Подтвердить пропуск поездки",()=>{
        if(w.episode?.step!==1)return;
        arriveInCamp(32);
        playQueuedScene(32,resumeGame);
      }]]),
  ],[
    "Вернуть машину на парковку",()=>show("Начать поездку заново?",
      "Машина вернётся к месту посадки. Выполненные офисные задания сохранятся.",
      [["Вернуться к журналу",enterEpisodeJournal],["Вернуть машину",recoverDachaCar]]),
  ]);
  if (office) actions.push(["Пропустить задание", () => {
    if (!morningTask()) return confirmOfficeSkip(officeIndex(), enterEpisodeJournal);
    show("Пропустить утреннюю сводку?",
      "Пропуск сохранится. Первое рабочее поручение останется доступно.",
      [["Вернуться к поручению", enterEpisodeJournal], ["Подтвердить пропуск", () => finishMorning(true)]]);
  }]);
  show(
    episodeTitle,
    progress + g.title + "\n\n" + g.hint + "\n\nЦель: " + g.place +
      (w.episode?.step===5 ? "\nНастройку радио можно пропустить после осмотра машины." : ""),
    actions,
  );
  return true;
}
function finishMorning(skip: boolean) {
  if (!w.episode || !morningTask()) return;
  if (skip) collected.add(skippedKey("opening:morning-report"));
  w.episode.morning = true;
  save();
  show(skip ? "Сводка пропущена" : "Заявка принята",
    "Можно доехать до управы на служебном автобусе, а от остановки пройти до рабочего терминала. Или весь путь пешком.",
    [["Продолжить пешком", resumeGame], ...commuteActions()]);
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
    ensureDachaCar();
    w.dayTime = Math.max(17.53, w.dayTime);
  }
  save();
  const station=officeStops[index];
  show(station.name,skip ? "Поручение пропущено. Следующая цель отмечена в журнале." : station.debrief,
    [["Продолжить", resumeGame], ...commuteActions()]);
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
  if(stage===1){
    notify(dachaContactHint());
    return true;
  }
  if (
    w.floor !== 1 ||
    w.lift ||
    w.player.car ||
    dist(w.player, g) > 2.8 ||
    (stage === 0 && !morningTask() &&
      activeOfficePoint()?.interior &&
      atBuilding(w.player) !== atBuilding(g))
  ) {
    notify("Подойдите пешком к цели · " + Math.ceil(dist(w.player, g)) + " м");
    return true;
  }
  if (stage === 0 && morningTask()) {
    if (atBuilding(w.player)) {
      notify("Выйдите через дверь [E] и проверьте сводку у подъезда [Q]");
      return true;
    }
    w.state = "reading";
    show(g.title, g.line, [
      ["Передать заявку №12", () => finishMorning(false)],
      ["Передать заявку №17", () => {
        notify("DV-17 — код дворового шкафа, а не номер заявки");
        episodeContact();
      }],
      ["Вернуться", resumeGame],
    ]);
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
          if(leavingCamp(stage,w.survival))meetStoryPet();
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
