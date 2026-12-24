import { pendingSceneFor, readPendingScene, type SceneId } from "../config/pendingScene";
import { world } from "../engine/state";
import { playFilm } from "../engine/cinema";
import { save } from "./save";

/** Queue BEFORE the progression transaction is saved, including checkpoint. */
export function queueScene(id: SceneId) {
  world.pendingScene = pendingSceneFor(id, world);
}
export function playQueuedScene(id: SceneId, after: () => void) {
  const pending = readPendingScene(world.pendingScene, world);
  playFilm(id, () => {
    // Completion and skip have identical persistence; never replay rewards.
    if (pending?.id === id && world.pendingScene?.id === pending.id && world.pendingScene.mark === pending.mark) {
      world.pendingScene = undefined;
      save();
    }
    after();
  });
}
