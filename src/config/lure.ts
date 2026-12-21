import type { Point } from "../engine/types";
export type Lure = Point & { until: number };
export const lureDuration = 10;
export const lureRange = 24;
export function audibleLure(from: Point, lure: Lure | undefined, now: number, hearing: number) {
  return lure && lure.until > now &&
    Math.hypot(lure.x - from.x, lure.z - from.z) < lureRange * Math.max(0, hearing)
    ? lure : undefined;
}
