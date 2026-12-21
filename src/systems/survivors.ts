import { world as w } from "../engine/state";
import type { Survivor, Point, Zombie } from "../engine/types";
import { route } from "../config/route";
import { voices } from "../config/voices";
import { moveEntity } from "../engine/collision";
import { dist } from "../engine/math";
import { clearLine, detour } from "./navigation";
import { hurtPlayer } from "./player";
import { killZombie } from "./infected";
import { notify } from "./hud";
import { noise, sound } from "./audio";
import { show, type Action } from "../ui/store";
import { save } from "./save";
import { resumeGame } from "./session";

const voiceFor = (s:Survivor):readonly [string,string] =>
  voices[s.id] ?? (s.camp
    ? ["Сторож у костра", "Садись к огню. Через низину пойдёшь — держись кочек: в камыше плохо видно, кто там шуршит."]
    : ["Дежурный бункера", "У нас есть укрытие, но за людьми никто не пришёл. На северной линии радио ещё ловит ответы."]);
export const nameOf = (s: Survivor) => voiceFor(s)[0].split(",")[0];
export function meet() {
  for (
    let id = 0;
    id <= Math.min(w.survival ? 1 : w.choices.length, route.length - 1);
    id++
  ) {
    if (w.people.some((s) => s.id === id)) continue;
    const point = route[id];
    w.people.push({
      id,
      x: point.x + 1.24,
      z: point.z - 0.44,
      step: 0,
      hp: 100,
      angle: 0,
      hostile: false,
      follow: false,
      cooldown: 0,
    });
  }
}
export function nearbyPerson() {
  if (w.floor > 1 || w.lift || w.player.car) return;
  return w.people
    .filter((s) => dist(s, w.player) < 2.6 && clearLine(w.player, s))
    .sort((a, b) => dist(w.player, a) - dist(w.player, b))[0];
}
export function speak(s: Survivor) {
  w.state = "reading";
  const actions: Action[] = [];
  const end = () => {
    save();
    resumeGame();
  };
  if (s.hp <= 0) {
    if (w.player.meds)
      actions.push([
        "Оказать помощь · 1 аптечка",
        () => {
          w.player.meds--;
          s.hp = 60;
          s.hostile = false;
          end();
        },
      ]);
  } else if (s.hostile) {
    if (w.supplies.food)
      actions.push([
        "Предложить мир · 1 паёк",
        () => {
          w.supplies.food--;
          s.hostile = false;
          end();
        },
      ]);
  } else {
    actions.push([
      s.follow ? "Жди здесь" : "За мной",
      () => {
        s.follow = !s.follow;
        end();
      },
    ]);
    if (s.hp < 100 && w.supplies.bandages)
      actions.push([
        "Перевязать · 1 бинт",
        () => {
          w.supplies.bandages--;
          s.hp = Math.min(100, s.hp + 50);
          end();
        },
      ]);
    if (w.vitals.bleeding && s.hp > 50)
      actions.push([
        "Попросить перевязку",
        () => {
          w.vitals.bleeding = false;
          end();
        },
      ]);
  }
  show(
    voiceFor(s)[0] + " · " + Math.ceil(s.hp) + " ОЗ",
    s.hp <= 0
      ? "Нужна аптечка."
      : s.hostile
        ? "Бросай оружие! Есть что предложить?"
        : voiceFor(s)[1],
    [...actions, ["Уйти", resumeGame]],
  );
}
export function wound(s: Survivor, damage: number, attacker = false) {
  if (attacker) {
    if (!s.hostile) notify(nameOf(s) + " открывает ответный огонь");
    s.hostile = true;
    s.follow = false;
  }
  s.hp = Math.max(0, s.hp - damage);
  s.flash = 0.16;
  if (!s.hp) {
    s.follow = false;
    notify(nameOf(s) + " ранен · нужна аптечка");
  }
}
function run(s: Survivor, to: Point, dt: number) {
  const direct = clearLine(s, to, 0.32, 1);
  if (!direct && (s.nextPath ?? 0) <= w.elapsed) {
    s.nextPath = w.elapsed + 0.65;
    s.path = detour({ ...s, radius: 0.32 }, to, 1);
  }
  if (direct) s.path = [];
  while (
    s.path?.length &&
    Math.hypot(s.x - s.path[0][0], s.z - s.path[0][1]) < 0.32
  )
    s.path.shift();
  const [x, z] = s.path?.[0] ?? [to.x, to.z];
  s.angle = Math.atan2(x - s.x, z - s.z);
  const speed = dist(s, to) > 6 ? 8.3 : 3.9;
  const fromX = s.x, fromZ = s.z;
  const hit = moveEntity(
    s,
    Math.sin(s.angle) * speed * dt,
    Math.cos(s.angle) * speed * dt,
    0.32,
    1,
  );
  if (hit?.type === "door" && s.follow) {
    w.openDoors.add(hit.id);
    hit.chunk.dirty = true;
  }
  const moved = Math.hypot(s.x - fromX, s.z - fromZ);
  s.step += moved * 1.9;
  s.moving = moved > 0.002;
}
export function updatePeople(dt: number) {
  meet();
  const sameFloor = w.floor === 1 && !w.lift;
  for (const s of w.people) {
    const distance = dist(s, w.player);
    if (s.hp <= 0 || distance > 38) continue;
    s.cooldown -= dt;
    s.flash = Math.max(0, (s.flash ?? 0) - dt);
    s.moving = false;
    let enemy: Zombie | undefined;
    let nearest = 14;
    for (const z of w.zombies) {
      if (z.hp <= 0) continue;
      const distance = dist(z, s);
      if (distance < nearest && clearLine(s, z, 0.06, 1)) {
        enemy = z;
        nearest = distance;
      }
    }
    const target =
      sameFloor && s.hostile && distance < 17 && clearLine(s, w.player, 0.06, 1)
        ? w.player : enemy;
    if (target) {
      s.angle = Math.atan2(target.x - s.x, target.z - s.z);
      if (s.cooldown <= 0) {
        s.cooldown = 0.82 + 0.08 * (s.id % 4);
        noise(0.12, 0.06);
        sound(103, 0.09, 0.045);
        w.tracers.push({
          x: (s.x + target.x) / 2,
          z: (s.z + target.z) / 2,
          length: dist(s, target),
          angle: s.angle,
          life: 0.13,
        });
        if ("radius" in target) {
          target.hp -= 29;
          target.flash = 0.1;
          if (target.hp <= 0) killZombie(target, false);
        } else hurtPlayer(8);
        if (w.player.hp <= 0) return;
      }
    } else if (sameFloor && (
      (s.follow && distance > 2.5) ||
      (s.hostile && distance < 24 && distance > 2)
    ))
      run(s, w.player, dt);
    else if (sameFloor && distance < 5)
      s.angle = Math.atan2(w.player.x - s.x, w.player.z - s.z);
  }
}
