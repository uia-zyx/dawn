import { formatDistance, type Mission } from "../config/expedition";
import {
  roadStories,
  roadStoryFor,
  roadStoryKey,
  roadStoryBonus,
  roadStoryOutcome,
  roadStoryStop,
  type RoadStory,
} from "../config/roadStories";
import { route } from "../config/route";
import { expedition, shore } from "../engine/region";
import { collected } from "../engine/world";
import { world } from "../engine/state";
import { dist } from "../engine/math";
import { show, type Action } from "../ui/store";
import { openFieldTask } from "./fieldTasks";
import { resumeGame } from "./session";
import { save } from "./save";

const has = (key: string) => collected.has(key);
const itemNames = {water:"вода", food:"еда", parts:"детали", bandages:"бинты"} as const;
const rewardText = (r:readonly [keyof typeof itemNames, number]) => `+${r[1]} · ${itemNames[r[0]]}`;
const outcome = (s: RoadStory) => roadStoryOutcome(s.id, has);
const locations = new WeakMap<Mission, ReturnType<typeof roadStoryStop>>();
function position(m: Mission) {
  let point = locations.get(m);
  if (!point) {
    point = roadStoryStop(m, (x, z) => shore(x, z) > 1.4);
    locations.set(m, point);
  }
  return point;
}
const unlocked = (s: RoadStory) =>
  world.journey.choices.length > s.post || has(roadStoryKey(s.id, "lead"));
const enabled = () =>
  !world.survival && !world.ending && world.choices.length >= route.length - 1;
function status(s: RoadStory, m: Mission) {
  const p = position(m);
  return `${s.title} · ${s.place} · ${formatDistance(dist(p, world.player))} · X ${Math.round(p.x)} Z ${Math.round(p.z)}`;
}

export function roadStoryLead(m: Mission, back: () => void): Action[] {
  const s = roadStoryFor(m.index);
  if (!s || outcome(s) !== undefined) return [];
  return [
    [
      `Побочное дело: ${s.title}`,
      () => {
        world.state = "reading";
        show(
          s.title,
          `${s.lead}\n\n${status(s, m)}\nБирюзовая метка на мини-карте. На месте нажмите E. Основное задание остаётся у поста.`,
          [
            [
              "Отметить в журнале",
              () => {
                collected.add(roadStoryKey(s.id, "lead"));
                save();
                resumeGame();
              },
            ],
            ["Назад к посту", back],
          ],
        );
      },
    ],
  ];
}

export function nearbyRoadStory(max: number) {
  if (!enabled()) return;
  let nearest: { s: RoadStory; x: number; z: number } | undefined;
  let distance = max;
  for (const s of roadStories) {
    if (!unlocked(s) || outcome(s) !== undefined) continue;
    const m = expedition[s.post];
    if (!m || dist(world.player, m) > max + 39) continue;
    const p = position(m),
      d = dist(world.player, p);
    if (d < distance) {
      distance = d;
      nearest = { s, ...p };
    }
  }
  return nearest;
}

export function roadStoryAction() {
  if (world.player.car || world.floor !== 1 || world.lift) return;
  const target = nearbyRoadStory(2.6);
  if (!target) return;
  return {
    label: `ПРОВЕРИТЬ · ${target.s.title.toUpperCase()}`,
    run: () => inspect(target.s),
  };
}

function inspect(s: RoadStory, warning = "") {
  world.state = "reading";
  const ready = roadStoryKey(s.id, "ready");
  if (s.puzzle && !has(ready)) {
    const puzzle = s.puzzle;
    return show(s.title, s.body, [
      [
        "Проверить на месте",
        () => {
          openFieldTask(
            puzzle,
            () => {
              collected.add(ready);
              save();
              inspect(s);
            },
            resumeGame,
          );
        },
      ],
      ["Отойти", resumeGame],
    ]);
  }
  const earlier = s.echo ? roadStories.find((p) => p.id === s.echo) : undefined;
  const branch = earlier && outcome(earlier);
  const reminder =
    earlier && branch !== undefined
      ? "\n\nИз журнала: " + earlier.branches[branch].journal
      : "";
  const bonus = roadStoryBonus(s,has);
  show(s.title, s.body + reminder + (bonus ? "\n\n" + bonus.note : "") + warning, [
    ...s.branches.map((b, i): Action => [
      b.action + (bonus?.branch === i ? " · " + rewardText(bonus.reward) : ""),
      () => {
        if (outcome(s) !== undefined) {
          resumeGame();
          return;
        }
        if (b.cost) {
          const [item, quantity] = b.cost;
          if (world.supplies[item] < quantity) {
            inspect(s, "\n\nНе хватает припасов. Можно выбрать другой способ.");
            return;
          }
          world.supplies[item] -= quantity;
        }
        if (b.reward) world.supplies[b.reward[0]] += b.reward[1];
        if (bonus?.branch === i) {
          world.supplies[bonus.reward[0]] += bonus.reward[1];
          collected.add(roadStoryKey(s.id,"linked"));
        }
        collected.add(roadStoryKey(s.id, i === 0 ? "a" : "b"));
        save();
        show(s.title, b.body + (bonus?.branch === i ? "\n\n" + bonus.note + " · " + rewardText(bonus.reward) : ""), [["Продолжить путь", resumeGame]]);
      },
    ]),
    ["Отойти", resumeGame],
  ]);
}

export function roadStoryJournal() {
  const open: string[] = [];
  const measured: string[] = [];
  for (const s of roadStories) {
    const done = outcome(s),
      m = expedition[s.post];
    if (done !== undefined) {
      measured.push(s.title + " — " + s.branches[done].journal + (s.linkedBonus && has(roadStoryKey(s.id,"linked")) ? " Связь с более ранним делом: " + rewardText(s.linkedBonus.reward) + "." : ""));
    } else if (m && unlocked(s)) {
      open.push(status(s, m));
    }
  }
  if (!open.length && !measured.length) return "";
  return (
    "\n\nПолевые истории · необязательно · завершено " + measured.length + "/" + roadStories.length + "\n" + [...open, ...measured].join("\n")
  );
}
