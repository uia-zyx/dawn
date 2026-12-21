import { playerHeight } from "./stairs";
import { elevation } from "../engine/region";
import { camera, projection } from "../engine/render";
import { rand } from "../engine/math";
import { world } from "../engine/state";
export function updateCamera(dt: number, instant = false) {
  const smooth = instant ? 1 : 1 - Math.exp(-9 * dt);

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
    (34 + playerHeight() + elevation(targetX, targetZ) - camera.position.y) *
    smooth;

  camera.position.z += (targetZ + 26 + sz - camera.position.z) * smooth;

  projection(world.player.car ? 0.78 : 0.94 - playerHeight() * 0.008, smooth);
  world.shake *= Math.exp(-9 * dt);
}
