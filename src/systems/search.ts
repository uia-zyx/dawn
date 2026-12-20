import { world as w } from "../engine/state";
import { chunks, collected, destroyed } from "../engine/world";
import { atBuilding, ruinKey } from "../engine/region";
import { dist, seeded } from "../engine/math";
import { show, type Action } from "../ui/store";
import { resumeGame } from "./session";
import { save } from "./save";
import type { Prop } from "../engine/types";

const names = {
  parts: "Деталь",
  food: "Паёк",
  bandages: "Бинт",
  water: "Вода",
  fuel: "Канистра",
  wood: "Доска",
};
export function contents(o: Prop) {
  const rng = seeded(o.x + (o.floor ?? 1) * 31, o.z);
  return (Object.keys(names) as (keyof typeof names)[])
    .map((k) => ({ k, rank: rng(), id: o.id + "/" + k }))
    .sort((a, b) => a.rank - b.rank)
    .slice(0, 3)
    .filter((v) => !collected.has(v.id));
}
export function collect(o: Prop, only?: string) {
  for (const { k, id } of contents(o))
    if (!only || id === only) {
      collected.add(id);
      w.supplies[k]++;
    }
  o.chunk.dirty = true;
}
export function nearbyAction() {
  if (w.player.car) return;
  const s = atBuilding(w.player);
  if (!s) return;
  if (
    s.floors > 1 &&
    !destroyed.has(ruinKey(s)) &&
    dist(w.player, { x: s.x - 2, z: s.z + 3 }) < 1.95
  ) {
    return {
      label: "ЛЕСТНИЦА",
      run() {
        w.state = "reading";
        const actions: Action[] = [];
        for (const n of [w.floor + 1, w.floor - 1])
          if (n >= 1 && n <= s.floors)
            actions.push([
              (n > w.floor ? "Подняться" : "Спуститься") + " · этаж " + n,
              () => {
                w.floor = n;
                for (const c of chunks.values()) c.dirty = true;
                save();
                resumeGame();
              },
            ]);
        show(s.name, "Этаж " + w.floor + " из " + s.floors, [
          ...actions,
          ["Остаться", resumeGame],
        ]);
      },
    };
  }
  for (const chunk of chunks.values())
    for (const o of chunk.objects)
      if (
        o.type === "crate" &&
        o.floor === w.floor &&
        dist(o, w.player) < 2.1
      ) {
        function inspect() {
          w.state = "reading";
          const items = contents(o);
          const actions: Action[] = items.map(({ k, id }) => [
            names[k] + " · взять",
            () => {
              collect(o, id);
              save();
              inspect();
            },
          ]);
          if (items.length)
            actions.push([
              "Забрать всё",
              () => {
                collect(o);
                save();
                resumeGame();
              },
            ]);
          show(
            "Ящик · этаж " + w.floor,
            items.length ? "Выберите припасы для рюкзака." : "Здесь пусто.",
            [...actions, ["Закрыть", resumeGame]],
          );
        }
        return { label: "ОСМОТРЕТЬ ЯЩИК", run: inspect };
      }
}
