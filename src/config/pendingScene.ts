import { checkpointMark } from "./checkpoints";
import { chapterSize, expeditionLength } from "./expedition";
import { route } from "./route";
import type { Episode } from "./episode";

export type SceneId = 0 | 4 | 8 | 11 | 14 | 20 | 21 | 22 | 31 | 32;
export type PendingScene = { id: SceneId; mark: string };
type Progress = { episode: Episode | null; choices: readonly boolean[]; journey: { choices: readonly boolean[] }; ending: string };

/** A known film may only resume at its own persisted milestone. Never execute
 * a progression callback or accept arbitrary IDs from a save. */
export function pendingSceneFor(id: SceneId, p: Progress): PendingScene | undefined {
  const n = p.choices.length, r = p.journey.choices.length, prologue = route.length - 1;
  let valid = false;
  switch (id) {
    case 0: valid = !p.ending && !p.episode && !n && !r; break;
    case 4: case 8: case 11: valid = !p.ending && n === id && !r; break;
    case 20: valid = !p.ending && n === prologue && !r; break;
    case 21: case 22: valid = !p.ending && n === prologue && r === (id - 20) * chapterSize; break;
    case 31: case 32: valid = !p.ending && p.episode?.step === 2 && !n && !r; break;
    case 14: valid = !!p.ending && n === prologue && r === expeditionLength; break;
  }
  return valid ? { id, mark: checkpointMark(p).key } : undefined;
}
export function readPendingScene(input: unknown, p: Progress): PendingScene | undefined {
  if (!input || typeof input !== "object" || Array.isArray(input)) return;
  const { id, mark } = input as Partial<PendingScene>;
  if (typeof id !== "number" || typeof mark !== "string") return;
  const expected = pendingSceneFor(id, p);
  if (expected?.mark === mark) return expected;
}
export const sceneDestination = (id: SceneId) => [0,14,20,21,22].includes(id) ? "journal" : "game";
