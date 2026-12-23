import {naturalGroundRelief} from "../config/groundRelief";
import {seedKey,fieldCell,fieldInCell,containsField,arable,fieldRidge,type Field} from "./scenery";
import { introCampGround } from "./episodeLayout";
import { sites, terrain } from "./region";
import { world } from "./state";
import { gradeWidth, surfaceHeight } from "./groundProfile";

let cachedSeed="",cachedKey=0;
const fields=new Map<string,Field|undefined>();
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
  if(cachedSeed!==world.seed){cachedSeed=world.seed;cachedKey=seedKey(world.seed);fields.clear();}
  let ridge=0;
  if(!strip&&arable(t)&&gap>7&&camp<.1){
    const a=Math.floor(x/fieldCell),b=Math.floor(z/fieldCell),key=a+","+b;
    if(!fields.has(key)){if(fields.size>=64)fields.delete(fields.keys().next().value!);fields.set(key,fieldInCell(cachedKey,a,b));}
    const field=containsField(fields.get(key),x,z);if(field)ridge=fieldRidge(field,x,z)*Math.min(1,(gap-7)/3);
  }
  return surfaceHeight(t,gap,camp,strip)+naturalGroundRelief(cachedKey,x,z,t,gap,camp,strip)+ridge;
}
