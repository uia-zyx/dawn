import { petMenu } from "./petStory";
import {toggleFlashlight} from "./flashlight";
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
import { pauseGame, resumeGame, unlockGameAudio } from "../systems/session";
import { world } from "../engine/state";
import { touchInput, resetTouchInput } from "./touchInput";
export const keys: Record<string, boolean> = {};
export {aimScreen as mouse} from "../engine/aimPointState";
import {aimScreen as mouse,setAimScreen} from "../engine/aimPointState";
// The canvas is the actual game surface. A pause/menu tap must not move
// the reticle or fire a round, and native touch aims without firing.
const isGameSurface=(target:EventTarget|null)=>target instanceof HTMLCanvasElement&&target.id==="game";
let aimingTouch:number|null=null;
addEventListener("pointermove",e=>{
  if(e.pointerType==="touch"){
    if(aimingTouch===e.pointerId&&world.state==="playing")setAimScreen(e.clientX,e.clientY);
  }else if(world.state==="playing"&&isGameSurface(e.target))setAimScreen(e.clientX,e.clientY);
});
addEventListener("pointerdown",e=>{
  if(e.isTrusted&&world.state==="playing"&&world.audio?.state!=="running")unlockGameAudio();
  if(world.state!=="playing"||!isGameSurface(e.target)||useUI.getState().modal)return;
  setAimScreen(e.clientX,e.clientY);
  if(e.pointerType==="touch"){
    aimingTouch=e.pointerId;
    (e.target as HTMLCanvasElement).setPointerCapture(e.pointerId);
    return;
  }
  if(e.button===0&&!world.player.car&&!disarmed())world.queuedShot=world.mouseDown=true;
});
function endPointer(e:PointerEvent){
  if(e.pointerType==="touch"){
    if(aimingTouch===e.pointerId)aimingTouch=null;
  }else if(e.button===0||e.type==="pointercancel")world.mouseDown=false;
}
addEventListener("pointerup",endPointer);
addEventListener("pointercancel",endPointer);
addEventListener("lostpointercapture",endPointer);

export function beginTouchFire(){
  if(world.state==="playing"&&!world.player.car&&!disarmed()&&!useUI.getState().modal){
    touchInput.firing=true;
    world.queuedShot=world.mouseDown=true;
  }
}
export function stopTouchFire(cancel=false){
  if(touchInput.firing){
    touchInput.firing=false;
    world.mouseDown=false;
    if(cancel)world.queuedShot=false;
  }
}
export function cancelTouchControls(){
  stopTouchFire(true);
  resetTouchInput();
  aimingTouch=null;
}

addEventListener("contextmenu", (e) => e.preventDefault());

addEventListener("keydown", (e) => {
  if (e.target instanceof HTMLInputElement) return;
  if (e.defaultPrevented || useUI.getState().modal) return;
  if(e.isTrusted&&!e.repeat&&world.state==="playing"&&world.audio?.state!=="running")unlockGameAudio();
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

  if(code==="Escape")e.preventDefault();
  performAction(code);
});

// Touch UI uses the canonical action directly, not a synthetic KeyboardEvent
// (so re-binding a desktop key never changes the touch button's meaning).
export function performAction(code:string) {
  if(useUI.getState().modal)return;
  if (world.state === "atlas" && (code === "KeyM" || code === "Escape"))
    return resumeGame();
  if (world.state === "playing" && code === "KeyM") {
    world.state = "atlas";
    world.mouseDown = world.queuedShot = false;
    cancelTouchControls();
    useUI.setState({ atlas: true });
    return;
  }
  if (code === "Escape") {
    if (world.state === "playing") {cancelTouchControls();pauseGame();}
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
  if (code === "KeyU") return toggleFlashlight();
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
}

addEventListener("keyup", (e) => {
  keys[resolveKey(e.code)] = false;
});

addEventListener("blur", () => {
  for (const k in keys) keys[k] = false;
  cancelTouchControls();
  world.mouseDown = world.queuedShot = false;

  if (world.state === "playing") pauseGame();
});

// Звук

document.addEventListener("visibilitychange",()=>{
  if(document.hidden){
    cancelTouchControls();
    for(const k in keys)keys[k]=false;
    world.mouseDown=world.queuedShot=false;
    if(world.state==="playing")pauseGame();
  }
});
addEventListener("orientationchange",cancelTouchControls);
