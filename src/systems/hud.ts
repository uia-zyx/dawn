import { useUI } from "../ui/store";
import { publishHUD } from "../ui/Hud";
import { drawMap, marker } from "../engine/map";
import { world } from "../engine/state";
export function notify(text: string) {
  useUI.setState({ message: text });
  world.messageTime = 2.2;
}

export function updateHUD(dt: number) {
  world.messageTime -= dt;
  world.damageFlash = Math.max(0, world.damageFlash - dt * 2.1);
  if(world.elapsed-useUI.getState().tick>.075){drawMap();marker()}
  publishHUD();
}
