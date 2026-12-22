import { world } from "../engine/state";
import { bindings } from "../config/controls";
import { keys } from "./input";
import {setAimScreen} from "../engine/aimPointState";
let held = new Set<string>();
let firing = false;
export function gamepad() {
  const pad = navigator.getGamepads?.().find((p) => p?.connected);
  const next = new Set<string>();
  if (pad && world.state === "playing") {
    const [x, y, a, b] = pad.axes;
    if (x < -0.28) next.add("KeyA");
    if (x > 0.28) next.add("KeyD");
    if (y < -0.28) next.add("KeyW");
    if (y > 0.28) next.add("KeyS");
    if (Math.hypot(a, b) > 0.25) {
      setAimScreen(innerWidth/2+a*innerHeight*.38,innerHeight/2+b*innerHeight*.27);
    }
    const codes = [
      "KeyE",
      "KeyV",
      "KeyR",
      "KeyQ",
      "ShiftLeft",
      "KeyF",
      "Space",
      "",
      "KeyI",
      "Escape",
    ];
    codes.forEach((code, i) => {
      if (code && pad.buttons[i]?.pressed) next.add(code);
    });
    if (pad.buttons[7]?.pressed) {
      world.mouseDown = true;
      firing = true;
    } else if (firing) {
      world.mouseDown = false;
      firing = false;
    }
  } else if (firing) {
    world.mouseDown = false;
    firing = false;
  }
  for (const code of held) if (!next.has(code)) keys[code] = false;
  for (const code of next)
    if (!held.has(code))
      window.dispatchEvent(
        new KeyboardEvent("keydown", { code: bindings[code] ?? code }),
      );
  held = next;
}
