import { updateFireVisuals } from "../engine/fireVisual";
import { world as w } from "../engine/state";
import { dist } from "../engine/math";
import { dynamic } from "../engine/render";
import { elevation } from "../engine/region";
import { bank, swimming } from "../engine/river";
import type { Action } from "../ui/store";
export function campActions(
  add: (label: string, enabled: boolean, action: Action[1]) => void,
) {
  const { player: p, supplies: s, vitals: v } = w;
  if (p.car) return;
  if (bank(p)) {
    add("Набрать речную воду", w.rawWater < 4, () => w.rawWater++);
    add("Рыбачить · 10 выносливости", p.stamina >= 10, () => {
      p.stamina -= 10;
      w.fish++;
    });
  }
  const warm = w.fires.some((f) => !f.brush && f.until>w.elapsed && dist(f, p) < 3);
  add(
    "Развести костёр · 3 дерева",
    !swimming(p) && !warm && s.wood >= 3,
    () => {
      s.wood -= 3;
      w.fires.push({ x: p.x, z: p.z, until: w.elapsed + 120 });
    },
  );
  if (!warm) return;
  add("Вскипятить воду", w.rawWater > 0, () => {
    w.rawWater--;
    s.water++;
  });
  add("Приготовить рыбу", w.fish > 0, () => {
    w.fish--;
    s.food++;
  });
  add("Согреться", v.temp < 36.9, () => (v.temp = 37));
}
export function drawFires() {
  w.fires = w.fires.filter((f) => f.until > w.elapsed);
  for (const f of w.fires) {
    if(dist(f,w.player)>30||f.brush)continue;
    for(const a of [-.7,.7])dynamic.box(f.x,elevation(f.x,f.z)+.18,f.z,.22,.21,1.15,0x553627,a);
  }
  updateFireVisuals();
}
