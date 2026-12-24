import type { Point } from "./types";
import { cell, excavated, roadDistance, shore } from "./region";
export const swimming = ({ x, z }: Point) =>
  shore(x, z) < 0 && (roadDistance(x, z) > 3.6 || excavated.has(cell(x, z)));
export const bank = ({ x, z }: Point) => shore(x, z) >= 0 && shore(x, z) < 3.75;


// The signed procedural shoreline sets the underwater ground profile.
// A bridge remains a dry driving surface over the same water.
export function waterDepth(p:Point) {
  const edge=shore(p.x,p.z);
  if(edge>=0||roadDistance(p.x,p.z)<=3.6&&!excavated.has(cell(p.x,p.z)))return 0;
  return Math.min(2.4,-edge*.23);
}

/** The legacy deck visual and its solid-surface audio share this style.
 * City bridges use their own continuous deck material. */
export const legacyBridgeStyle=(x:number,z:number)=>Math.floor(Math.abs(Math.sin(Math.floor(x/96)*13+Math.floor(z/96)*47)*3));
/** Signed shore alone describes the river below a bridge, not what touches
 * the boot. Preserve the existing shallow-water threshold and use the
 * authoritative dry deck/excavation rule from waterDepth. */
export function footContactSurface(p:Point,g:{edge:number;surface?:string}):{water:boolean;bridge?:"floor"|"pavement"}{
  if(g.edge>=0)return {water:false};
  const depth=waterDepth(p);
  return {water:g.edge<-.1&&depth>0,bridge:depth===0?(g.surface||legacyBridgeStyle(p.x,p.z)!==0?"pavement":"floor"):undefined};
}
