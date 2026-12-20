import { Atlas } from "./ui/Atlas";
import { useUI } from "./ui/store";
import { recover } from "./systems/save";
export { recover };
import { Hud } from "./ui/Hud";
import { Modal } from "./ui/Modal";
import { Menu } from "./ui/Menu";
import "./systems/loop";
export function App() {
  return (
    <>
      <Hud />
      {useUI((s) => s.atlas) && <Atlas />}
      <Menu />
      <Modal />
    </>
  );
}
