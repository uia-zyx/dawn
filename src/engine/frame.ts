import { engine, scene, camera, graphics } from "./render";
import {updateFilmGrain} from "./filmGrain";
import { paintCompatibility, showCompatibility } from "./compatibilityCanvas";
import { isClearPatch } from "./visibleFrame";
import { world } from "./state";

let mode: "auto" | "canvas" = "auto";
try {
  if (localStorage.getItem("ds.render") === "canvas") mode = "canvas";
} catch {}
let compatible = false,
  lost = false,
  checking = false,
  sequence = 0,
  ready = false;
let armedAt=0;
let blackFrames = 0,
  retried = false,
  nextCheck = 0,
  checkpoint = "";
const game = document.getElementById("game")!;
const pixels = new Uint8Array(12 * 12 * 4);

function useFallback(active: boolean) {
  if (compatible === active) return;
  compatible = active;
  game.dataset.renderer = active ? "canvas" : "webgl";
  showCompatibility(active);
  if (active) ready = true;
}
export function armFrameCheck() {
  sequence++;
  armedAt=performance.now();
  blackFrames = 0;
  nextCheck = 0;
  checking = false;
  ready = compatible;
}
export function toggleRenderer() {
  mode = mode === "canvas" || compatible ? "auto" : "canvas";
  try {
    localStorage.setItem("ds.render", mode);
  } catch {}
  const changed = compatible;
  useFallback(mode === "canvas" || lost);
  if (changed && !compatible) scene.shadowsEnabled = world.shadows;
  retried = false;
  armFrameCheck();
}
export const canAdvanceFrame = () => ready || compatible;
export const rendererLabel = () =>
  compatible ? "совместимый Canvas" : "3D WebGL";

engine.onContextLostObservable.add(() => {
  lost = true;
  armFrameCheck();
  useFallback(true);
});
engine.onContextRestoredObservable.add(() => {
  lost = false;
  if (mode === "auto") useFallback(false);
  retried = false;
  armFrameCheck();
});
game.dataset.renderer = "webgl";
if (mode === "canvas") useFallback(true);
window.addEventListener("resize", armFrameCheck);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) armFrameCheck();
});

async function check(now: number, stamp: number) {
  const size = 12,
    w = engine.getRenderWidth(true),
    h = engine.getRenderHeight(true);
  if (document.hidden || checking || w < 8 || h < 8) return;
  if (w < 40 || h < 40) {
    ready = true;
    return;
  }
  const clear = [
    scene.clearColor.r * 255,
    scene.clearColor.g * 255,
    scene.clearColor.b * 255,
  ];
  checking = true;
  // readPixels reads synchronously before its Promise resolves in the
  // WebGL engine. Issue each relevant read within the current frame.
  const offsets = [
    [0.5, 0.5],
    [0.29, 0.62],
    [0.71, 0.41],
  ];
  try {
    let count = 0;
    for (const [x, y] of offsets) {
      const result = engine.readPixels(
        Math.floor(w * x) - 6,
        Math.floor(h * y) - 6,
        size,
        size,
        true,
        false,
        pixels,
      );
      const noScene = isClearPatch(pixels, clear);
      void result.catch(() => {});
      if (!noScene) break;
      count++;
    }
    if (stamp !== sequence) return;
    if (count !== offsets.length) {
      ready = true;
      if (compatible && mode === "auto" && !lost) useFallback(false);
      blackFrames = 0;
      nextCheck = now + 5200;
      return;
    }
    if (compatible) {
      nextCheck = now + 1700;
      return;
    }
    blackFrames++;
    ready = false;
    nextCheck = now + 160;
    if (blackFrames < 3) return; // Allow startup shader compilation.
    if (!retried && scene.shadowsEnabled) {
      // The first native PBR receiver has more variants to link than the old
      // StandardMaterial. Don't mistake asynchronous first compilation for
      // a broken shadow device. Recovery still runs after this bounded grace.
      if(world.state==="playing"&&now-armedAt<4800&&scene.getMaterialByName("earth")?.getClassName()==="PBRMaterial")
        return;
      retried = true;
      scene.shadowsEnabled = false;
      blackFrames = 0;
      nextCheck = now + 175;
      return;
    }
    useFallback(true);
    nextCheck = now + 1700;
  } catch {
    if (stamp === sequence) {
      useFallback(true);
      nextCheck = now + 1700;
    }
  } finally {
    if (stamp === sequence) checking = false;
  }
}
export function drawFrame(filmKey?: number) {
  const film = filmKey !== undefined;
  const key = film ? `film-${filmKey}` : "game";
  if (key !== checkpoint) {
    checkpoint = key;
    armFrameCheck();
  }
  if (!film && scene.activeCamera !== camera) scene.activeCamera = camera;
  const view = scene.activeCamera ?? camera;
  if (compatible) {
    paintCompatibility(view, film);
    // Keep a slow WebGL probe behind the usable 2D frame. Once the browser
    // has compiled/recovered, return to 3D without pausing or restarting.
    if (mode === "canvas" || lost || performance.now() < nextCheck) return;
  }
  try {
    updateFilmGrain(view,engine,graphics.active,film,ready&&!compatible,performance.now()>=nextCheck);
    // The animation loop is owned by the game (not Engine.runRenderLoop);
    // explicitly set the WebGL frame boundaries for timers and render state.
    engine.beginFrame();
    try {
      scene.render();
    } finally {
      engine.endFrame();
    }
    const now = performance.now();
    if (now >= nextCheck) void check(now, sequence);
  } catch {
    useFallback(true);
    nextCheck = performance.now() + 1700;
    paintCompatibility(view, film);
  }
}
