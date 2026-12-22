import { petMenu } from "./petStory";
import { disarmed } from "./episode";
import { nextShot, previousShot, toggleFilmPause } from "../engine/cinema";
import { throwLure } from "./lure";
import { drainFuel, refuel } from "./fuel";
import { throwIncendiary } from "./incendiary";
import { igniteGrass } from "./grassAction";
import { excavate } from "./excavate";
import { weapons } from "../config/weapons";
import { resolveKey } from "../config/controls";
import { interact, melee } from "./interactions";
import { inventory } from "./survival";
import { useUI } from "../ui/store";
import { heal } from "../systems/player";
import { reload } from "../systems/combat";
import { cycleWeather } from "../systems/weather";
import { sound } from "../systems/audio";
import { journal, contact } from "../systems/radio";
import { pauseGame, resumeGame } from "../systems/session";
import { world } from "../engine/state";
export const keys: Record<string, boolean> = {};
export const mouse = {
  x: innerWidth / 2,
  y: innerHeight / 2,
};

addEventListener("mousemove", (e) => {
  mouse.x = e.clientX;
  mouse.y = e.clientY;

  const crosshair = document.getElementById("crosshair");
  if (crosshair) {
    crosshair.style.left = mouse.x + "px";
    crosshair.style.top = mouse.y + "px";
  }
});

addEventListener("pointerdown", (e) => {
  if (e.button === 0 && world.state === "playing" && !world.player.car && !disarmed()) {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    world.queuedShot = world.mouseDown = true;
  }
});

addEventListener("pointerup", () => {
  world.mouseDown = false;
});

addEventListener("contextmenu", (e) => e.preventDefault());

addEventListener("keydown", (e) => {
  if (e.target instanceof HTMLInputElement) return;
  if (e.defaultPrevented || useUI.getState().modal) return;
  if (world.state === "film") {
    if (e.target instanceof HTMLButtonElement && ["Enter", "Space"].includes(e.code))
      return;
    if (["Escape", "Enter", "Space", "ArrowLeft", "ArrowRight", "KeyP"].includes(e.code)) {
      e.preventDefault();
      if (!e.repeat) {
        if (e.code === "ArrowLeft") previousShot();
        else if (e.code === "KeyP") toggleFilmPause();
        else nextShot(e.code === "Escape");
      }
    }
    return;
  }
  const code = resolveKey(e.code);
  keys[code] = true;

  if (code === "Space") e.preventDefault();
  if (e.repeat) return;

  if (world.state === "atlas" && (code === "KeyM" || code === "Escape"))
    return resumeGame();
  if (world.state === "playing" && code === "KeyM") {
    world.state = "atlas";
    world.mouseDown = false;
    useUI.setState({ atlas: true });
    return;
  }
  if (code === "Escape") {
    e.preventDefault();
    if (world.state === "playing") pauseGame();
    else if (world.state === "paused") resumeGame();
    return;
  }

  if (world.state !== "playing") return;
  if(disarmed()&&(["KeyG","KeyV","KeyX","KeyL","KeyB","KeyR","KeyI","KeyP","KeyF","KeyT","KeyY"].includes(code)||code.startsWith("Digit")))return;

  if (world.lift && ["KeyE", "KeyG", "KeyQ"].includes(code)) return;
  if (world.floor > 1 && ["KeyG", "KeyQ"].includes(code)) return;
  if (code === "KeyG") return excavate();
  if (code === "KeyQ") return contact();
  if (code === "KeyJ") return journal();
  if (code === "KeyH") return petMenu();
  if (code === "KeyE") interact();
  if (code === "KeyI") return inventory();
  if (code === "KeyV") melee();
  if (code === "KeyX") return throwLure(mouse.x, mouse.y);
  if (code === "KeyT") return drainFuel();
  if (code === "KeyY") return refuel();
  if (code === "KeyL") return igniteGrass();
  if (code === "KeyB") return throwIncendiary(mouse.x,mouse.y);
  if (code === "KeyR") reload();
  if (code === "KeyF") heal();

  if (code === "KeyP") {
    cycleWeather();
  }

  for (let i = 0; i < weapons.length; i++) {
    if (code === "Digit" + (i + 1)) {
      world.currentWeapon = i;
      world.reloadTime = 0;
      sound(470, 0.06, 0.04);
    }
  }
});

addEventListener("keyup", (e) => {
  keys[resolveKey(e.code)] = false;
});

addEventListener("blur", () => {
  for (const k in keys) keys[k] = false;
  world.mouseDown = false;

  if (world.state === "playing") pauseGame();
});

// Звук
