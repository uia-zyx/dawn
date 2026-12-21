import { collected } from "../engine/world";
import { shore } from "../engine/region";
import { zones } from "../config/anomalies";
import type { Point } from "../engine/types";
import { hashField, type FieldPuzzle } from "../config/fieldChallenges";
import { openFieldTask } from "./fieldTasks";
import { save } from "./save";

export const traceKey = (index: number) => "field:trace:legacy:" + index;
export const solvedKey = (kind: "legacy" | "remote" | "final", index = 0) =>
  `field:solved:${kind}:${index}`;
export const skippedKey = (id: string) =>
  "field:skipped:" + id.replace(/^field:solved:/, "");
export const fieldDone = (id: string) => collected.has(id);
export function markField(id: string) {
  collected.add(id);
  save();
}
export function lockField(
  id: string,
  puzzle: FieldPuzzle,
  after: () => void,
  cancel: () => void,
) {
  if (fieldDone(id) || fieldDone(skippedKey(id))) {
    after();
    return;
  }
  openFieldTask(
    puzzle,
    () => {
      markField(id);
      after();
    },
    cancel,
    () => {
      markField(skippedKey(id));
      after();
    },
  );
}
export function takeTracePoint(target: Point, index: number, seed: string) {
  // Seeded, geographically stable points; don't ask a mission to point into
  // a river or choose based on which chunks happen to be streamed.
  const bias = hashField(seed + ":" + index) % 12;
  let there: Point | undefined,
    best = -Infinity;
  for (let n = 0; n < 36; n++) {
    const a = (((bias + n) % 12) * Math.PI) / 6;
    const r = 19 + Math.floor(n / 12) * 7;
    const x = target.x + Math.sin(a) * r,
      z = target.z + Math.cos(a) * r;
    const bank = shore(x, z);
    if (bank < 1.6 || Math.hypot(x - zones[1].x, z - zones[1].z) < 15) continue;
    const score = Math.min(9, bank) * 0.6 - n * 0.011;
    if (score > best) {
      best = score;
      there = { x, z };
    }
  }
  return there ?? { x: target.x, z: target.z };
}
