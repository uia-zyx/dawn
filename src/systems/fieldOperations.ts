import {
  fieldSteps,
  fieldCargo,
  fieldComparison,
  opKey,
  opFallback,
  opPosition,
  type OperationStep,
} from "../config/fieldOperations";
import type { Mission } from "../config/expedition";
import { expedition, shore } from "../engine/region";
import { world } from "../engine/state";
import { collected } from "../engine/world";
import { dist } from "../engine/math";
import { route } from "../config/route";
import { show, type Action } from "../ui/store";
import { skippedKey, solvedKey } from "./fieldProgress";
import { openFieldRadio, openFieldTask } from "./fieldTasks";
import { resumeGame } from "./session";
import { notify } from "./hud";
import { save } from "./save";

const cached = new WeakMap<Mission, ReturnType<typeof opPosition>[]>();
const next = (m: Mission) =>
  fieldSteps(m)?.findIndex(
    (_: OperationStep, i: number) => !collected.has(opKey(m.index, i)),
  ) ?? -1;
let observation: { mission: number; step: number; started: number } | undefined;
function mandatoryStops(m: Mission) {
  return m.task === "signal" ? 2 : m.stops.length;
}

export function operationTarget(m: Mission) {
  if (m.index !== world.journey.choices.length) return;
  const stage = next(m),
    steps = fieldSteps(m);
  if (
    !steps ||
    stage < 0 ||
    world.journey.stage < mandatoryStops(m) - 1 ||
    collected.has(solvedKey("remote", m.index)) ||
    collected.has(skippedKey(solvedKey("remote", m.index)))
  )
    return;
  let points = cached.get(m);
  if (!points) {
    points = steps.map((_, i) =>
      opPosition(m, i, (p) => shore(p.x, p.z) > 1.55),
    );
    cached.set(m, points);
  }
  return { ...points[stage], stage, step: steps[stage], total: steps.length };
}
export function operationForPlayer() {
  if (world.survival || world.ending || world.choices.length < route.length - 1)
    return;
  const m = expedition[world.journey.choices.length];
  const target = m && operationTarget(m);
  if (!target) return;
  return { m, ...target };
}
function complete(m: Mission, stage: number, alt = false, message?: string) {
  const step = fieldSteps(m)?.[stage];
  if (!step || collected.has(opKey(m.index, stage))) return;
  collected.add(opKey(m.index, stage));
  if (alt) collected.add(opFallback(m.index, stage));
  if (step[0] === "recover") collected.add(fieldCargo(m.index));
  if (step[0] === "deliver") collected.delete(fieldCargo(m.index));
  if (next(m) === -1) {
    collected.add(solvedKey("remote", m.index));
    collected.delete(fieldCargo(m.index));
  }
  save();
  resumeGame();
  notify(message ?? step[3]);
}
export function operate(m: Mission) {
  const t = operationTarget(m);
  if (
    !t ||
    world.floor !== 1 ||
    world.lift ||
    world.player.car ||
    dist(t, world.player) > 3.2
  ) {
    resumeGame();
    return notify("Подойдите пешком к полевому объекту");
  }
  const [kind, place, task, , puzzle] = t.step;
  const finish = (alt = false, message?: string) =>
    complete(m, t.stage, alt, message);
  // Authored local puzzles are bound to this physical site and use the same
  // save/cargo/progression transaction and explicit non-confirmed fallback.
  if(puzzle){
    openFieldTask(puzzle,()=>finish(),resumeGame,
      ()=>finish(true,"Проверка пропущена. Результат не подтверждён; сомнение сохранено в журнале."));
    return;
  }
  if (kind === "observe") {
    const ongoing =
      observation?.mission === m.index &&
      observation.step === t.stage &&
      world.elapsed >= observation.started;
    if (!ongoing) {
      observation = { mission: m.index, step: t.stage, started: world.elapsed };
      resumeGame();
      return notify(
        "Останьтесь у отметки 4 секунды, затем проверьте снова [E]",
      );
    }
    if (world.elapsed - observation!.started < 3.8) {
      resumeGame();
      return notify("Нужно дождаться ещё одной отметки");
    }
    observation = undefined;
    finish();
    return;
  }
  if (kind === "compare") {
    openFieldTask(
      { kind: "evidence", title: place, ...fieldComparison(m.index) },
      () => finish(),
      resumeGame,
      () =>
        finish(
          true,
          "Сверка не завершена. Отметка о сомнении оставлена в журнале.",
        ),
    );
    return;
  }
  if (kind === "deliver" && !collected.has(fieldCargo(m.index))) {
    world.state = "reading";
    show(
      place,
      "Оригинал отсутствует. Можно сдать только неподтверждённое сообщение.",
      [
        [
          "Сдать сообщение без оригинала",
          () =>
            finish(
              true,
              "Передано сообщение без оригинала; проверка понадобится на следующем посту.",
            ),
        ],
        ["Отойти", resumeGame],
      ],
    );
    return;
  }
  if (kind === "signal") {
    openFieldRadio(
      {
        title: place,
        frequency: 919 + (m.index % 31),
        clue: `Рабочий канал на боковой крышке: ${((919 + (m.index % 31)) / 10).toFixed(1).replace(".", ",")} МГц. Настройте приёмник у устройства.`,
      },
      () => finish(),
      resumeGame,
      () => finish(true, "Отметка о связи передана на бумаге"),
    );
    return;
  }
  if (kind === "repair" || kind === "triage" || kind === "trade") {
    const item =
      kind === "triage" ? "bandages" : kind === "trade" ? "food" : "parts";
    const name =
      kind === "triage" ? "бинт" : kind === "trade" ? "паёк" : "деталь";
    const fallback =
      kind === "triage"
        ? "Передать направление на лазарет"
        : kind === "trade"
          ? "Показать маршрут на карте"
          : "Отметить обход";
    world.state = "reading";
    show(
      place,
      task +
        ". Можно оставить запас или выполнить обходной вариант без расхода.",
      [
        [
          `${task} · −1 ${name}`,
          () => {
            if (world.supplies[item] < 1) {
              resumeGame();
              return notify("Припаса нет: доступен обходной вариант");
            }
            world.supplies[item]--;
            finish();
          },
        ],
        [
          fallback,
          () =>
            finish(true, "Принят обходной вариант. Решение будет в журнале."),
        ],
        ["Отойти", resumeGame],
      ],
    );
    return;
  }
  if (kind === "load") {
    const car = world.cars.find((c) => c.hp > 0 && dist(c, t) < 9);
    world.state = "reading";
    show(
      place,
      "Груз нужно подготовить к доставке. Машина рядом позволяет погрузить его без расхода сил.",
      [
        ...(car ? [["Погрузить в машину", () => finish()] as Action] : []),
        [
          "Перенести груз вручную",
          () => {
            world.vitals.rest = Math.max(0, world.vitals.rest - 6);
            finish(true, "Груз перенесён вручную · отдых −6");
          },
        ],
        ["Отойти", resumeGame],
      ],
    );
    return;
  }
  finish();
}

export function nearbyOperation() {
  if (world.player.car || world.floor !== 1 || world.lift) return;
  const t = operationForPlayer();
  return t && dist(world.player, t) <= 3.2
    ? { label: t.step[2].toUpperCase(), run: () => operate(t.m) }
    : undefined;
}

export function operationJournal(m: Mission) {
  const steps = fieldSteps(m);
  if (!steps) return "";
  const completed = steps.flatMap((step, i) =>
    collected.has(opKey(m.index, i))
      ? [
          collected.has(opFallback(m.index, i))
            ? `Обходной способ · ${step[1]}`
            : step[3],
        ]
      : [],
  );
  const target = operationTarget(m);
  return [
    ...completed,
    ...(collected.has(skippedKey(solvedKey("remote", m.index)))
      ? ["Полевой обход записан без подтверждения."]
      : []),
    ...(collected.has(fieldCargo(m.index)) ? ["На руках: полевой груз."] : []),
    ...(target
      ? [
          `Следующее действие [E]: ${target.step[2]} · ${target.step[1]} · X ${Math.round(target.x)} Z ${Math.round(target.z)}`,
        ]
      : []),
  ].join("\n");
}

export function cancelObservationWhenAway() {
  if (!observation) return;
  const t = operationForPlayer();
  if (
    !t ||
    t.m.index !== observation.mission ||
    t.stage !== observation.step ||
    dist(t, world.player) > 4.4
  )
    observation = undefined;
}
