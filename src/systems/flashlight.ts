import {world} from "../engine/state";
import {notify} from "./hud";

/** The player's torch is separate from muzzle flash and car headlights.
 * Its last choice is saved with the campaign, without an extra save write. */
export function toggleFlashlight(){
  if(world.state!=="playing")return;
  if(world.player.car){notify("ФОНАРЬ · пешком");return;}
  world.flashlight=!world.flashlight;
  notify(world.flashlight?"ФОНАРЬ ВКЛЮЧЁН":"ФОНАРЬ ВЫКЛЮЧЕН");
}
