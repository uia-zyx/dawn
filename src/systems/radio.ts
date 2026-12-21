import { tapeCount, tapeJournal } from "./recordings";
import type { Action } from "../ui/store";
import { playFilm } from "../engine/cinema";
import { voices, memory } from "../config/voices";
import { zones } from "../config/anomalies";
import { show } from "../ui/store";
import { weapons } from "../config/weapons";
import { route, endings } from "../config/route";
import { dist } from "../engine/math";
import { spawnZombie } from "../systems/infected";
import { changeWeather } from "../systems/weather";
import { sound } from "../systems/audio";
import { resumeGame } from "../systems/session";
import { notify } from "../systems/hud";
import { save } from "../systems/save";
import { world } from "../engine/state";
export const goal = () =>
  world.survival || world.ending ? null : route[world.choices.length];
export function journal() {
  world.state = "reading";
  const g = goal();
  show(
    g?.title || world.ending || "Выживание",
    (g
      ? "Цель — " +
        g.place +
        " · " +
        Math.ceil(dist(world.player, g)) +
        " м\nПодойдите к жёлтому маяку и нажмите Q."
      : endings[world.ending] ||
        "Исследуйте районы с разной плотностью заражённых. В этом режиме прогресс кампании сохраняется отдельно.") +
      "\n\n" +
      world.choices
        .map(
          (v, i) => route[i].title + " — " + (v ? route[i].yes : route[i].no),
        )
        .slice(-4)
        .join("\n"),
    [
      ["Вернуться", resumeGame],
      ...(!world.survival
        ? [
            [
              "Бумажные звёзды · " + tapeCount() + " / 3",
              () => tapeJournal(journal),
            ] as Action,
          ]
        : []),
      ...(world.seen.length
        ? ([
            [
              "Наблюдения",
              () =>
                show(
                  "Аномалии",
                  world.seen
                    .map((i) => zones[i].name + " · " + zones[i].note)
                    .join("\n\n"),
                  [["Вернуться", resumeGame]],
                ),
            ],
          ] as Action[])
        : []),
    ],
  );
}
export function finish(name: string) {
  world.ending = name;
  save();
  playFilm(14, journal);
}
export function contact() {
  if (world.zone === 1) return notify("Радиосвязь недоступна");
  const g = goal();
  if (!g) return journal();
  if (dist(world.player, g) > 3)
    return notify(
      "Подойдите к маяку · " + Math.ceil(dist(world.player, g)) + " м",
    );
  world.state = "reading";
  sound(540, 0.13);
  const n = world.choices.length;
  const [speaker, line] = voices[n];
  const actor = world.people.find((p) => p.id === n);
  const recording =
    !!actor &&
    (actor.hp <= 0 || actor.hostile || (actor.floor??1)!==world.floor || actor.stair || dist(actor, world.player) > 5);
  const story =
    (recording ? "Архивная запись · " + speaker + "\n" : "") +
    memory(n, world.choices) +
    g.text;
  if (n === 13) {
    const support = world.choices.filter(Boolean).length;
    const options = ["Тишина"];
    if (tapeCount() >= 3) options.push("Бумажные звёзды");
    if (world.choices[8] && world.choices[11] && support >= 7)
      options.push("Новый рассвет");
    if (world.choices[9] && support >= 4) options.push("Последний поезд");
    if (!world.choices[10]) options.push("Наследие");
    if (support < 4) options.push("Один среди мёртвых");
    return show(
      g.title,
      story + "\n\n" + speaker + " — «" + line + "»",
      options.map((name) => [name, () => finish(name)]),
    );
  }
  function choose(yes: boolean) {
    world.choices.push(yes);
    if (yes) {
      world.player.hp = Math.min(100, world.player.hp + 20);
      if (n === 1)
        world.cars.forEach((c) => {
          if (c.hp > 0) c.hp = c.maxHp;
        });
    } else {
      world.player.meds++;
      weapons[1].reserve += 30;
    }
    if (yes && actor && !recording && [2, 5, 7, 12].includes(n))
      actor.follow = true;
    if (n === 4 && yes) world.supplies.fuel += 2;
    if (n === 6 && yes) world.vitals.temp = 37;
    if (n === 9 && yes) world.supplies.food += 3;
    if (n === 3) changeWeather(4);
    if (n === 6) changeWeather(2);
    if (n === 12 && yes) for (let i = 0; i < 2; i++) spawnZombie();
    world.player.invincible = 2;
    save();
    if ([3, 7, 10].includes(n)) return playFilm(n + 1, resumeGame);
    resumeGame();
    notify(
      yes
        ? "Союзники оказали помощь · +20 к здоровью"
        : "+1 аптечка · +30 патронов",
    );
  }
  show(n + 1 + " / " + g.title, story, [
    [g.yes, () => choose(true)],
    [g.no, () => choose(false)],
    [
      (recording ? "Прослушать · " : "Поговорить · ") + speaker,
      () => show(speaker, "«" + line + "»", [["Вернуться к выбору", contact]]),
    ],
  ]);
}
