import { world } from "../engine/state";
import { bindings } from "../config/controls";
import { keys, mouse } from "./input";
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
      mouse.x = innerWidth / 2 + a * innerHeight * 0.38;
      mouse.y = innerHeight / 2 + b * innerHeight * 0.27;
      const cursor = document.getElementById("crosshair")!;
      cursor.style.left = mouse.x + "px";
      cursor.style.top = mouse.y + "px";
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
