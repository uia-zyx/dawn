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
