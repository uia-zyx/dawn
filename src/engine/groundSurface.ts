import {naturalGroundRelief} from "../config/groundRelief";
import {seedKey} from "./scenery";
import { introCampGround } from "./episodeLayout";
import { sites, terrain } from "./region";
import { world } from "./state";
import { gradeWidth, surfaceHeight } from "./groundProfile";

let cachedSeed="",cachedKey=0;
export function authoredGroundHeight(
  x: number,
  z: number,
  t = terrain(x, z),
  plots = sites,
) {
  const limit = gradeWidth(t.h) + 4;
  let gap = limit,
    strip = false;
  for (const p of plots) {
    const dx = Math.abs(p.x - x),
      dz = Math.abs(p.z - z);
    if (p.kind === 0 && dz < 35 && Math.abs(x - p.x - 14) < 4 && t.edge > 0.6)
      strip = true;
    const d = Math.max(dx, dz) - p.radius;
    if (d < gap) gap = d;
  }
  const camp =
    world.episode && world.episode.step >= 2 ? introCampGround(x, z) : 0;
  if(cachedSeed!==world.seed){cachedSeed=world.seed;cachedKey=seedKey(world.seed);}
  return surfaceHeight(t,gap,camp,strip)+naturalGroundRelief(cachedKey,x,z,t,gap,camp,strip);
}
