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
    if (dist(f, w.player) > 30) continue;
    const base=elevation(f.x,f.z);
    if(!f.brush) for (const a of [-0.7, 0.7])
      dynamic.box(f.x, base+0.18, f.z, 0.22, 0.21, 1.15, 0x553627, a);
    for (let i = 0; i < 6; i++) {
      const h = (0.5 + 0.3 * Math.sin(w.elapsed * 9 + i))*(f.brush?.73:1);
      dynamic.box(
        f.x + 0.21 * Math.cos(i),
        base+0.33+h/2,
        f.z + 0.21 * Math.sin(i),
        0.22,
        h,
        0.22,
        i % 2 ? 0xffbe28 : 0xff5811,
      );
    }
    for (let i = 0; i < 6; i++) {
      const t = (w.elapsed + i * 0.55) % 3.3;
      dynamic.box(f.x + t * 0.27, base+1+t, f.z, 0.16, 0.16, 0.16, 0x757675);
    }
  }
}
