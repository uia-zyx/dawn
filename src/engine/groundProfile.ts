import { smooth } from "./massifs";

/** Match the exact diagonal and planar triangles used by the land mesh. */
export function groundTriangle(
  nw: number,
  ne: number,
  sw: number,
  se: number,
  u: number,
  v: number,
) {
  return u + v <= 1
    ? nw + u * (ne - nw) + v * (sw - nw)
    : se + (1 - u) * (sw - se) + (1 - v) * (ne - se);
}

/** Sample the two winter channels of the actual 33x33 ground lattice,
 * using exactly the same triangles as the land mesh. The third (scorch)
 * channel remains local to the original ground, not micro-relief props. */
export function groundWinterMask(samples:readonly number[],vertex:number,u:number,v:number):[number,number]{
  const k=vertex*3;
  const channel=(offset:number)=>groundTriangle(samples[k+offset],samples[k+99+offset],
    samples[k+3+offset],samples[k+102+offset],u,v);
  return [channel(0),channel(1)];
}

/** Higher cuts need a wider feather; width scales with the bedrock relief. */
export const gradeWidth = (height: number) => Math.max(12, height * 2.5);
export const featherGrade = (
  height: number,
  clearance: number,
  maxWidth = Infinity,
) => height * smooth(clearance / Math.min(maxWidth, gradeWidth(height)));

export function surfaceHeight(
  t: { h: number; edge: number; road: number; street: number },
  padGap: number,
  camp: number,
  strip: boolean,
) {
  const road = t.road < 3.65 || strip;
  // A road crossing remains at the bridge/ford deck rather than water depth.
  if (t.edge < 0) return road ? 0 : Math.max(-1.5, t.edge * 0.45);
  return strip ? 0 : featherGrade(t.h, padGap - 4) * (1 - camp);
}

export function groundNormal(
  west: number,
  east: number,
  north: number,
  south: number,
) {
  const x = west - east,
    z = north - south,
    l = Math.hypot(x, 2, z);
  return [x / l, 2 / l, z / l] as const;
}
