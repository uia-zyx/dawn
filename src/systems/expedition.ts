import { queueScene } from "./scenePersistence";
import { fieldCargo } from "../config/fieldOperations";
import { collected } from "../engine/world";
import { expeditionPassengerMeters, transitActions } from "./expeditionTransit";
import { operationJournal, operationTarget, operate } from "./fieldOperations";
import { roadStoryJournal, roadStoryLead } from "./roadStories";
import { remoteChallenge } from "../config/fieldChallenges";
import { lockField, skippedKey, solvedKey } from "./fieldProgress";
import { expedition } from "../engine/region";
import {
  formatDistance,
  nextRoadPoint,
  remainingRoute,
  type Mission,
} from "../config/expedition";
import { chapters } from "../config/expeditionStory";
import { world as w } from "../engine/state";
import { route } from "../config/route";
import {vehicleSpec} from "../config/offroad";
import {routeFuelMinimumLiters,tankLiters,tankPercent} from "../config/fuelTransfer";
import { dist } from "../engine/math";
import { createCar, repairCar } from "./vehicles";
import { resumeGame } from "./session";
import { save } from "./save";
import { show } from "../ui/store";

export const prologueLength = route.length - 1;
export const onExpedition = () =>
  !w.survival && !w.ending && w.choices.length >= prologueLength;
export function mission(): Mission | undefined {
  return onExpedition()
    ? expedition[Math.min(w.journey.choices.length, expedition.length - 1)]
    : undefined;
}
export function fieldStops(m: Mission) {
  if (m.task !== "signal" || m.trail.length < 2) return m.stops;
  // A separate stop on approach to the relay, on the mapped road itself.
  return [m.trail[Math.max(0, m.trail.length - 3)], m.stops[0]];
}
export function localGoal(m: Mission) {
  const resolved = w.journey.choices.length === expedition.length;
  const stops = fieldStops(m);
  const index = Math.min(w.journey.stage, stops.length - 1);
  const local = stops[index];
  const prop = !resolved && operationTarget(m);
  if(prop)return {...m,x:prop.x,z:prop.z,place:prop.step[1]};
  return {
    ...m,
    ...(resolved ? m : local),
    place:
      resolved || index === stops.length - 1
        ? m.place
        : m.task === "cross"
          ? (index ? "Дальний знак" : "Вход на переход") + " · " + m.place
          : (m.task === "signal" ? "Табличка связи · " : "Следы · ") + m.place,
  };
}
export function routeArrow() {
  const m = mission();
  if (!m) return;
  const finish = localGoal(m);
  if (dist(w.player, finish) <= 350) return finish;
  return nextRoadPoint(m.trail, w.player);
}
export function expeditionActions(m:Mission,back:()=>void) {
  const prop=operationTarget(m);
  const actions=transitActions(m,fieldStops(m)[0],back);
  if(prop && dist(m,w.player)<=43)actions.push(["Отметить обход полевой работы",()=>show(
    "Отметить обход?",
    "Если объект недоступен или нет времени, можно записать неподтверждённое наблюдение. Основной выбор останется на посту.",
    [
      ["Вернуться в журнал",back],
      ["Записать обход",()=>{
        collected.add(skippedKey(solvedKey("remote",m.index)));
        collected.delete(fieldCargo(m.index));
        save();
        resumeGame();
      }],
    ],
  )]);
  return actions;
}

export function journalSummary(m: Mission) {
  const n = w.journey.choices.length;
  const chapter = chapters[m.chapter];
  const last = n && expedition[n - 1];
  const progress = last ? last.cumulative : 0;
  return [
    `Глава ${m.chapter + 1}/3 · ${chapter.title}`,
    chapter.line,
    `Посты: ${n}/${expedition.length} · Маршрут: ${formatDistance(progress)} / ${formatDistance(remainingRoute(expedition, 0))}`,
    `Фактически: пешком ${formatDistance(w.journey.walked)} · за рулём ${formatDistance(w.journey.driven)} · пассажиром ${formatDistance(expeditionPassengerMeters())}`,
    ...(last
      ? [
          `Последствие: ${w.journey.choices[n - 1] ? last.resultA : last.resultB}`,
        ]
      : []),
    "М → «Маршрут» показывает путь. Сверяйте ориентиры, расстояние и направление; тонкий круг мини-карты отмечает район цели.",
  ].join("\n") + [last && operationJournal(last),operationJournal(m)].filter(Boolean).map(s=>"\n\n"+s).join("") + roadStoryJournal();
}
export function provision(m?: Mission, shared = true) {
  const p = w.player,
    v = w.vitals,
    s = w.supplies;
  const near = [p.car, ...w.cars].find((c) => c && c.hp > 0 && dist(c, p) < 23);
  if (near) {
    const next=expedition[w.journey.choices.length];
    const capacity=vehicleSpec(near.style).liters;
    const reserve=routeFuelMinimumLiters(near.style,next?.distance??0);
    // Keep fuel already earned; dispatch only enough for the next leg plus
    // reserve. A new/spare vehicle still arrives with its normal full tank.
    near.fuel=tankPercent(capacity,Math.max(tankLiters(capacity,near.fuel),reserve));
    repairCar(near, 22, 0.22);
    near.bog = undefined;
  } else if (m) {
    // At a road junction always leave a working ride if the survivor walked
    // in or lost their vehicle. A previously serviced junction cannot repeat.
    const from = m.trail[m.trail.length - 2];
    const d = dist(from, m) || 1,
      dx = (from.x - m.x) / d,
      dz = (from.z - m.z) / d;
    const c = createCar(
      m.x + dx * 17 + dz * 2,
      m.z + dz * 17 - dx * 2,
      0x776a4a,
      0,
      "pickup",
    );
    c.angle = Math.atan2(-dx, -dz);
  } else if (onExpedition()) {
    // At the prologue departure a spare car waits on the original building's drive.
    const x = route[12].x,
      z = route[12].z;
    const c = createCar(x + 1.5, z + 15, 0x776a4a, 0, "pickup");
    c.angle = Math.PI * 0.5;
    w.fuelStock = Math.max(w.fuelStock, 35);
  } else {
    // Old saves may enter the road campaign nearly dry.
    w.fuelStock = Math.max(w.fuelStock, 35);
  }
  v.hunger = Math.max(v.hunger, 86);
  v.water = Math.max(v.water, 91);
  v.rest = Math.max(v.rest, 81);
  v.temp = Math.max(v.temp, 36.8);
  v.bleeding = false;
  p.hp = Math.min(100, p.hp + 28);
  s.water = Math.max(s.water, shared ? 12 : 13);
  s.food = Math.max(s.food, shared ? 8 : 9);
  s.parts = Math.max(s.parts, 1);
  s.bandages = Math.max(s.bandages, 1);
  if (!shared) s.fuel = Math.max(s.fuel, 1);
}
export function visit(
  m: Mission,
  onChapter: (chapter: number) => void,
  onFinal: () => void,
) {
  w.state = "reading";
  const n = w.journey.choices.length;
  if (n === expedition.length) return onFinal();
  const i = w.journey.stage,
    stops = fieldStops(m);
  if (i < stops.length - 1) {
    const text =
      m.task === "signal"
        ? "На дорожной табличке указан местный канал. Снимите показания и проверьте его у поста."
        : m.task === "search"
          ? "На месте осталась улика. Сначала осмотри её, потом сверишь её с тем, что ждёт у поста."
          : i === 0
            ? "Начало перехода отмечено. Пройди по дорожному полотну до дальнего знака."
            : "Дальний знак найден. На посту можно открыть проход или пустить людей в обход.";
    return show(m.title, text + "\n\n" + m.scene, [
      [
        m.task === "signal"
          ? "Прочесть табличку"
          : m.task === "search"
            ? "Взять улику"
            : i === 0
              ? "Отметить вход"
              : "Проверить выход",
        () => {
          w.journey.stage++;
          save();
          resumeGame();
        },
      ],
      ["Отойти", resumeGame],
    ]);
  }
  if(operationTarget(m))return operate(m);
  lockField(
    solvedKey("remote", n),
    remoteChallenge(n, m.task, m.title, m.place, m.scene, w.seed),
    () => resolvePost(m, n, onChapter, onFinal),
    resumeGame,
  );
}
function resolvePost(
  m: Mission,
  n: number,
  onChapter: (chapter: number) => void,
  onFinal: () => void,
) {
  const last = expedition[n - 1];
  const echo = last
    ? "В эфире с прошлого поста: " +
      (w.journey.choices[n - 1] ? last.resultA : last.resultB) +
      "\n\n"
    : "";
  function decide(a: boolean) {
    w.journey.choices.push(a);
    w.journey.stage = 0;
    provision(m, a);
    const next=expedition[n+1];
    if(next && next.chapter!==m.chapter) queueScene(next.chapter===1?21:22);
    save();
    if (w.journey.choices.length === expedition.length) return onFinal();
    return show(
      m.title,
      (a ? m.resultA : m.resultB) + "\n\nМашина и припасы обслужены на посту.",
      [
        [
          "Дальше по маршруту",
          () => {
            if (expedition[n + 1].chapter !== m.chapter)
              onChapter(expedition[n + 1].chapter);
            else resumeGame();
          },
        ],
      ],
    );
  }
  show(`${m.chapter + 1}/3 · ${m.title}`, echo + m.scene, [
    [m.yes, () => decide(true)],
    [m.no, () => decide(false)],
    ...roadStoryLead(m,()=>resolvePost(m,n,onChapter,onFinal)),
    ["Отойти", resumeGame],
  ]);
}
