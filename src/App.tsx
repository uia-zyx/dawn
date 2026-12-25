import { FieldPanel } from "./ui/FieldPanel";
import { Film } from "./ui/Film";
import { useEffect } from "react";
import { world } from "./engine/state";
import { launch } from "./systems/session";
import { Atlas } from "./ui/Atlas";
import { useUI } from "./ui/store";
import { recover, saved } from "./systems/save";
export { recover };
import { Hud } from "./ui/Hud";
import { PickupToast } from "./ui/PickupToast";
import {TouchControls} from "./ui/TouchControls";
import { Modal } from "./ui/Modal";
import { Menu } from "./ui/Menu";
import "./systems/loop";
export function App() {
  useEffect(() => {
    if(sessionStorage.getItem("ds.resumeCheckpoint")||sessionStorage.getItem("ds.resumeSave")){
      const fromCheckpoint=!!sessionStorage.getItem("ds.resumeCheckpoint");
      sessionStorage.removeItem("ds.resumeCheckpoint");
      sessionStorage.removeItem("ds.resumeSave");
      if(saved){launch(true);if(fromCheckpoint)world.player.invincible=Math.max(world.player.invincible,8);return;}
    }
    const restart = sessionStorage.getItem("ds.restart");
    if (restart) {
      sessionStorage.removeItem("ds.restart");
      const [seed, free, difficulty] = JSON.parse(restart);
      world.seed = seed;
      world.difficulty = difficulty;
      launch(false, free);
    }
  }, []);
  return (
    <>
      <Hud />
      <PickupToast />
      <TouchControls />
      <Film />
      {useUI((s) => s.atlas) && <Atlas />}
      <Menu />
      <Modal />
      <FieldPanel />
    </>
  );
}
