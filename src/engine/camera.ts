import { cameraHeight, cameraDepth, cameraRatio } from "../config/cameraView";
import {setCanopyFocus} from "../config/canopyReveal";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { playerHeight } from "./stairs";
import { elevation } from "../engine/region";
import { camera, projection } from "../engine/render";
import {vehicleRenderPose} from "./vehiclePresentation";
import { world } from "../engine/state";
const lookAt = new Vector3();
let shakeTime=0;
export function updateCamera(dt: number, instant = false) {
  const smooth = instant ? 1 : 1 - Math.exp(-9 * dt);
  const height = playerHeight();
  // Pull the camera out slightly on upper floors to reveal the street below.
  const heightPullback = Math.min(7, Math.max(0, height) * 0.3);

  let targetX = world.player.x;
  let targetZ = world.player.z;

  if (world.player.car) {
    const car=instant?world.player.car:vehicleRenderPose(world.player.car);
    targetX=car.x+car.vx*.18;
    targetZ=car.z+car.vz*.18;
  }

  // Continuous impact shake, not independently randomized at each FPS.
  shakeTime+=dt;
  const sx=instant?0:Math.sin(shakeTime*31.7)*world.shake;
  const sz=instant?0:Math.sin(shakeTime*25.1+1.4)*world.shake;

  camera.position.x += (targetX + sx - camera.position.x) * smooth;

  const ground=elevation(targetX,targetZ);
  setCanopyFocus(world.player.x,ground+height+.93,world.player.z,!world.player.car);
  camera.position.y +=
    (cameraHeight + height + heightPullback + ground - camera.position.y) *
    smooth;

  camera.position.z += (targetZ + cameraDepth + heightPullback * cameraRatio + sz - camera.position.z) * smooth;

  // Rebuild the target in the camera's current world-space frame instead
  // of leaving stale view state after a cut, resize, or large position jump.
  camera.setTarget(lookAt.set(camera.position.x,camera.position.y-cameraHeight,camera.position.z-cameraDepth));
  projection(world.player.car ? 0.78 : 0.94 - Math.min(0.21, height * 0.012), smooth);
  world.shake *= Math.exp(-9 * dt);
}
