import {announcePickup} from "./lootFeedback";
import {bearing} from "../config/exploration";
import {explorationJournal} from "./exploration";
import { allCars, parkedCars } from "./entityStream";
import { petJournalActions } from "./petStory";
import { finalChallenge, legacyChallenge } from "../config/fieldChallenges";
import {
  fieldDone,
  lockField,
  markField,
  solvedKey,
  takeTracePoint,
  traceKey,
} from "./fieldProgress";
import { episodeContact, enterEpisodeJournal, introGoal } from "./episode";
import { repairCar } from "./vehicles";
import { formatDistance, optionsForEnding } from "../config/expedition";
import {
  expeditionActions,
  journalSummary,
  localGoal,
  mission,
  prologueLength,
  provision,
  visit,
} from "./expedition";
import { tapeCount, tapeJournal } from "./recordings";
import type { Action } from "../ui/store";
import { queueScene, playQueuedScene } from "./scenePersistence";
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
export const goal = () => {
  if (world.survival || world.ending) return null;
  const opening = introGoal();
  if (opening) return opening;
  const remote = mission();
  if (remote) return localGoal(remote);
  const n = world.choices.length,
    point = route[n];
  if (!point || fieldDone(traceKey(n))) return point;
  return {
    ...point,
    ...takeTracePoint(point, n, world.seed),
    place: "Осмотр · " + point.place,
    trace: true as const,
  };
};
export function journal() {
  if (enterEpisodeJournal()) return;
  world.state = "reading";
  const g = goal(),
    m = mission();
  show(
    g?.title || world.ending || "Выживание",
    (m ? journalSummary(m) + "\n\n" : "") +
      (g
        ? "Цель — " +
          g.place +
          " · " +
          formatDistance(dist(world.player, g)) +
          "\nНаправление: "+bearing(world.player,g)+". Ищите описанные ориентиры у дороги. У полевого объекта нажмите E; у сюжетного поста — Q. Обход полевой работы не выбирает исход за вас."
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
      ["Полевая тетрадь · "+world.discoveries.length,()=>explorationJournal(journal)],
      ...petJournalActions(journal),
      ...(m?expeditionActions(m,journal):[]),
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
    false,undefined,"journal",
  );
}
export function finish(name: string) {
  world.ending = name;
  queueScene(14);
  save();
  playQueuedScene(14, journal);
}
function chooseEnding() {
  lockField(
    solvedKey("final"),
    finalChallenge(world.seed),
    endingOptions,
    resumeGame,
  );
}
function endingOptions() {
  const final = route.at(-1)!;
  const options = optionsForEnding(world.choices, world.journey, tapeCount());
  const [speaker, line] = voices.at(-1)!;
  world.state = "reading";
  show(
    final.title,
    final.text + "\n\n" + speaker + " — «" + line + "»",
    options.map((name) => [name, () => finish(name)]),
  );
}
export function contact() {
  if (episodeContact()) return;
  if (world.zone === 1) return notify("Радиосвязь недоступна");
  const g = goal();
  if (!g) return journal();
  if (dist(world.player, g) > 3)
    return notify(
      "Дальше: " + g.place + " · " + bearing(world.player,g) + " · " + formatDistance(dist(world.player, g)),
    );
  if (world.floor !== 1 || world.lift)
    return notify("Спуститесь на уровень дороги");
  const remote = mission();
  if (remote)
    return visit(
      remote,
      (chapter) => playQueuedScene(chapter===1?21:22, journal),
      chooseEnding,
    );
  const n = world.choices.length;
  if (!fieldDone(traceKey(n))) {
    world.state = "reading";
    return show("Осмотр · " + g.title, traceDescription(n), [
      [
        "Отметить находку",
        () => {
          markField(traceKey(n));
          resumeGame();
          notify("Запись в журнале · подойдите к основному посту");
        },
      ],
      ["Отойти", resumeGame],
    ]);
  }
  lockField(
    solvedKey("legacy", n),
    legacyChallenge(n, route[n].title, world.seed),
    () => legacyOptions(n),
    resumeGame,
  );
}
const traceNotes = [
  "В стороне от автобуса остался оторванный ремешок от рации. На внутренней стороне подписано: «Анна».",
  "У мастерской на старом ящике табличка с порядком пуска. Не бросайте генератор сразу под нагрузку.",
  "На носилках у подъезда листок с переводом пациентов. Теперь его можно сверить с журналом в приёмном покое.",
  "На кожухе передатчика бирка с рабочим каналом паромщика. Мира оставила копию на станции.",
  "У берега видны прогнившие секции. Переправа нанесена на схему: сверяйте её на посту.",
  "Перед воротами лежат список семей и запись о припасах. Сверьте сведения с дежурным на посту.",
  "На резервном ящике видна предупреждающая надпись: щитовая рассчитана только на одну линию.",
  "У промёрзшей опоры заметка полевого радиста: для вызова помощи нужен местный канал.",
  "Из ящика у входа выступает край карточки каталога: опыт с голосом и подавление хранили раздельно.",
  "На насыпи отмечены закрытые ветки. Сравните метки с картой стрелочного пульта.",
  "В ящике у КПП осталась крышка с номерами отводов. Они должны совпасть со свежими замерами.",
  "У двери на упаковке накопителя инструкция Анны по проверке записей и их сохранению.",
  "На машине конвоя бирка со ссылкой на рабочий канал. Старый общий канал утром отключили.",
];
const traceDescription = (index: number) =>
  traceNotes[index] ??
  "На месте есть записка дежурного с указаниями по проверке.";
function legacyOptions(n: number) {
  const g = route[n];
  world.state = "reading";
  sound(540, 0.13);
  const [speaker, line] = voices[n];
  const actor = world.people.find((p) => p.id === n);
  const recording =
    !!actor &&
    (actor.hp <= 0 ||
      actor.hostile ||
      (actor.floor ?? 1) !== world.floor ||
      actor.stair ||
      dist(actor, world.player) > 5);
  const story =
    (recording ? "Архивная запись · " + speaker + "\n" : "") +
    memory(n, world.choices) +
    route[n].text;
  function choose(yes: boolean) {
    world.choices.push(yes);
    if (yes) {
      world.player.hp = Math.min(100, world.player.hp + 20);
      if (n === 1)
        for(const c of allCars())if(c.hp>0){repairCar(c,c.maxHp,1);parkedCars.touch(c);}
    } else {
      world.player.meds++;
      weapons[1].reserve += 30;
      announcePickup([{id:"med",count:1},{id:"ammo",count:30}]);
    }
    if (n === 4 && yes) {world.supplies.fuel += 2;announcePickup([{id:"fuel",count:2}]);}
    if (n === 6 && yes) world.vitals.temp = 37;
    if (n === 9 && yes) {world.supplies.food += 3;announcePickup([{id:"food",count:3}]);}
    if (n === 3) changeWeather(4);
    if (n === 6) changeWeather(2);
    if (n === 12 && yes) for (let i = 0; i < 2; i++) spawnZombie();
    world.player.invincible = 2;
    if (world.choices.length === prologueLength) {
      provision();
      queueScene(20);
      save();
      return playQueuedScene(20, journal);
    }
    const film = n===3?4:n===7?8:n===10?11:undefined;
    if(film)queueScene(film);
    save();
    if(film)return playQueuedScene(film, resumeGame);
    resumeGame();
    notify(
      yes
        ? "Союзники оказали помощь · +20 к здоровью"
        : "+1 аптечка · +30 патронов",
    );
  }
  show("Расследование · " + (n + 1) + " / " + g.title, story, [
    [route[n].yes, () => choose(true)],
    [route[n].no, () => choose(false)],
    [
      (recording ? "Прослушать · " : "Поговорить · ") + speaker,
      () => show(speaker, "«" + line + "»", [["Вернуться к выбору", contact]]),
    ],
  ]);
}
