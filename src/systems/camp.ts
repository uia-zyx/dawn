import { updateFireVisuals } from "../engine/fireVisual";
import { world as w } from "../engine/state";
import { dist } from "../engine/math";
import { bodyVolumes } from "../engine/render";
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
    const y=elevation(f.x,f.z);
    // Rounded charred logs and a small broken stone ring use the existing
    // pooled volume batch, rather than a new mesh/light per log.
    for(const a of [-.70,.57])bodyVolumes.box(f.x,y+.12,f.z,.18,.18,1.06,0x493729,a,0,.03,"wood");
    const angle=(Math.sin(f.x*13+f.z*7)*4)%6.28;
    for(let i=0;i<7;i++){
      const a=i*Math.PI*2/7+angle,r=.63+.035*Math.sin(i*3.2);
      bodyVolumes.box(f.x+Math.cos(a)*r,y+.075,f.z+Math.sin(a)*r,.23,.15,.29,i%2?0x77746b:0x5d5a55,a,0,0,"stone");
    }
  }
  updateFireVisuals();
}
