import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { playerHeight } from "./stairs";
import { elevation } from "../engine/region";
import { camera, projection } from "../engine/render";
import { rand } from "../engine/math";
import { world } from "../engine/state";
const lookAt = new Vector3();
export function updateCamera(dt: number, instant = false) {
  const smooth = instant ? 1 : 1 - Math.exp(-9 * dt);
  const height = playerHeight();
  // Pull the camera out slightly on upper floors to reveal the street below.
  const heightPullback = Math.min(7, Math.max(0, height) * 0.3);

  let targetX = world.player.x;
  let targetZ = world.player.z;

  if (world.player.car) {
    targetX += world.player.car.vx * 0.18;
    targetZ += world.player.car.vz * 0.18;
  }

  let sx = rand(-world.shake, world.shake);
  let sz = rand(-world.shake, world.shake);

  camera.position.x += (targetX + sx - camera.position.x) * smooth;

  camera.position.y +=
    (34 + height + heightPullback + elevation(targetX, targetZ) - camera.position.y) *
    smooth;

  camera.position.z += (targetZ + 26 + heightPullback * 0.74 + sz - camera.position.z) * smooth;

  // Rebuild the target in the camera's current world-space frame instead
  // of leaving stale view state after a cut, resize, or large position jump.
  camera.setTarget(lookAt.set(camera.position.x,camera.position.y-34,camera.position.z-26));
  projection(world.player.car ? 0.78 : 0.94 - Math.min(0.21, height * 0.012), smooth);
  world.shake *= Math.exp(-9 * dt);
}
