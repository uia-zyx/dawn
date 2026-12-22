import { sample, seedKey } from "../engine/scenery";
import type { Point } from "../engine/types";

export const permissionKey=(id:string)=>"safe-passage:"+id;
export const warningKey=(id:string)=>"band-warning:"+id;
export const combatKey=(id:string)=>"band-anger:"+id;
export const retaliationKey=(id:string)=>"band-attacked:"+id;
export type BandStance = "neutral" | "warned" | "agreed" | "hostile";

export function bandStance(flags:ReadonlySet<string>,id:string,hostile=false):BandStance {
  if(hostile||flags.has(combatKey(id)))return "hostile";
  if(flags.has(permissionKey(id)))return "agreed";
  return flags.has(warningKey(id))?"warned":"neutral";
}

export function bandProfile(id:string) {
  const patrolling=seedKey(id)%3!==0;
  return patrolling
    ? {name:"Патруль «Скитальцы»",patrolling,deal:"water" as const,price:"1 вода",
       aside:"По сухому краю низины можно обойти лагерь. Там, где растёт осока, дорога ушла под воду."}
    : {name:"Застава «Зольники»",patrolling,deal:"food" as const,price:"1 паёк",
       aside:"Обойти заставу можно по обочине. За ней держись старых столбов, а не просеки."};
}

/** Bounded, repeatable game NPC route: the patrol remains tethered to its home camp. */
export function bandPatrol(anchor:Point,id:number,elapsed:number):Point {
  const salt=seedKey(String(id)), stride=Math.floor((elapsed+id%7)/8)%4;
  const phase=sample(salt,id%513,1,4301)*Math.PI*2;
  const angle=phase+stride*Math.PI*.5;
  const radius=[3.1,2.0,3.8,1.3][stride];
  return {x:anchor.x+radius*Math.cos(angle),z:anchor.z+radius*Math.sin(angle)};
}
