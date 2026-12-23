import {precompileFrameShaders,resetShaderWarmup} from "./shaderWarmup";
import { engine, scene, camera, graphics } from "./render";
import {updateFilmGrain} from "./filmGrain";
import { paintCompatibility, showCompatibility } from "./compatibilityCanvas";
import { isClearPatch } from "./visibleFrame";
import { nextFrameRecovery, recoveryLimits } from "./frameRecovery";
import { world } from "./state";
import "./rendererStatus.css";

const backend=engine.isWebGPU?"webgpu":"webgl";

let mode: "auto" | "canvas" = "auto";
try {
  if (localStorage.getItem("ds.render") === "canvas") mode = "canvas";
} catch {}
let compatible = false,
  lost = false,
  checking = false,
  sequence = 0,
  ready = false;
let armedAt=0, blackFrames=0, retried=false, nextCheck=0, checkpoint="";
let reason="warming";
const game = document.getElementById("game")!;
const pixels = new Uint8Array(12 * 12 * 4);
const status = document.createElement("div");
status.id="renderer-status";
status.setAttribute("role","status");
status.hidden=true;
document.body.appendChild(status);

function setStatus(message:string, nextReason:string, waiting=false) {
  reason=nextReason;
  game.dataset.rendererStatus=reason;
  if(status.textContent!==message)status.textContent=message;
  status.hidden=!message;
  status.dataset.waiting=String(waiting);
}
function useFallback(active:boolean) {
  if (compatible === active) return;
  compatible = active;
  game.dataset.renderer = active ? "canvas" : backend;
  showCompatibility(active);
  ready=active;
}
function fallback(nextReason:string) {
  useFallback(true);
  setStatus(mode==="canvas"?"Совместимый Canvas · выбран в настройках":
    lost?"WebGL потерян · восстановление устройства":
      "Временный Canvas · восстановление 3D", nextReason);
}
export function armFrameCheck() {
  sequence++;
  armedAt=performance.now();
  blackFrames=0;
  nextCheck=0;
  checking=false;
  ready=compatible;
  if(!compatible)setStatus("Подготовка материалов и освещения…","warming",true);
}
export function toggleRenderer() {
  mode = mode === "canvas" || compatible ? "auto" : "canvas";
  try {localStorage.setItem("ds.render", mode);} catch {}
  if(mode==="canvas"||lost)fallback(mode==="canvas"?"manual":"context-lost");
  else {
    useFallback(false);
    scene.shadowsEnabled=world.shadows;
    retried=false;
    armFrameCheck();
  }
}
export const canAdvanceFrame = () => ready || compatible;
export const rendererLabel = () =>
  compatible ? (mode==="canvas"?"совместимый Canvas":"временный Canvas · восстановление 3D") :
    ready ? "3D "+backend.toUpperCase() : "3D "+backend.toUpperCase()+" · подготовка";

engine.onContextLostObservable.add(() => {
  lost=true;
  resetShaderWarmup();
  armFrameCheck();
  fallback("context-lost");
});
engine.onContextRestoredObservable.add(() => {
  lost=false;
  if(mode==="auto"){useFallback(false);scene.shadowsEnabled=world.shadows;}
  retried=false;
  armFrameCheck();
});
game.dataset.renderer=backend;
if(mode==="canvas")fallback("manual");
window.addEventListener("resize", armFrameCheck);
document.addEventListener("visibilitychange", () => {
  if(!document.hidden)armFrameCheck();
});

function warmup(now:number, why:string) {
  if(compatible){
    nextCheck=now+recoveryLimits.recoveryProbeMs;
    return;
  }
  if(ready){
    // A runtime loss of a visible frame gets its own recovery window.
    armedAt=now;
    blackFrames=0;
    retried=false;
  }
  ready=false;
  blackFrames++;
  let pending=false;
  try {pending=!engine.areAllEffectsReady();}catch {}
  const action=nextFrameRecovery(now-armedAt,blackFrames,pending,scene.shadowsEnabled,retried);
  nextCheck=now+135;
  if(action==="retry-shadows"){
    // Shadow variants get a full preparation window of their own.
    retried=true;
    scene.shadowsEnabled=false;
    scene.resetCachedMaterial();
    armedAt=now;
    blackFrames=0;
    setStatus("Подготовка 3D · повторная проверка теней…","retry-shadows",true);
  } else if(action==="canvas"){
    fallback(why);
    nextCheck=now+recoveryLimits.recoveryProbeMs;
  } else {
    setStatus(pending?"Компиляция шейдеров 3D…":"Подготовка материалов и освещения…",
      "warming",true);
  }
}

// Check the actual displayed buffer, not simply that a mesh exists or its
// material isReady(). GL readPixels issues synchronously in this WebGL engine.
async function check(now:number, stamp:number) {
  const size=12,w=engine.getRenderWidth(true),h=engine.getRenderHeight(true);
  if(document.hidden||checking||w<8||h<8)return;
  if(w<40||h<40){
    ready=true;
    setStatus("",backend);
    return;
  }
  const clear=[scene.clearColor.r*255,scene.clearColor.g*255,scene.clearColor.b*255];
  checking=true;
  const offsets=[[.5,.5],[.29,.62],[.71,.41],[.18,.25],[.82,.74]];
  try {
    let count=0;
    // Ensure the probe targets the screen, including after a camera postpass
    // or a film shadow map. Never read a leftover intermediate framebuffer.
    engine.restoreDefaultFramebuffer();
    const probe=engine.isWebGPU?new Uint8Array(pixels.length):pixels;
    for(const [x,y] of offsets){
      probe.fill(0);
      const result=engine.readPixels(Math.floor(w*x)-6,Math.floor(h*y)-6,
        size,size,true,engine.isWebGPU,probe);
      if(engine.isWebGPU){await result;if(stamp!==sequence)return;}else void result.catch(()=>{});
      const noScene=isClearPatch(probe,clear);
      if(!noScene)break;
      count++;
    }
    if(stamp!==sequence)return;
    if(count!==offsets.length){
      if(compatible&&mode==="auto"&&!lost)useFallback(false);
      ready=true;
      blackFrames=0;
      // A healthy native frame does not need repeated synchronous GPU readback.
      // Resize, context events, camera/renderer transitions and draw errors re-arm.
      nextCheck=Infinity;
      setStatus("",backend);
      return;
    }
    warmup(now,"empty-frame");
  } catch {
    if(stamp===sequence)warmup(now,"readback-error");
  } finally {
    if(stamp===sequence)checking=false;
  }
}
export function drawFrame(filmKey?:number) {
  const film=filmKey!==undefined;
  const key=film?`film-${filmKey}`:"game";
  if(!film&&scene.activeCamera!==camera)scene.activeCamera=camera;
  const view=scene.activeCamera??camera;
  if(key!==checkpoint){
    const changedCamera=checkpoint.startsWith("film-")!==film;
    checkpoint=key;
    // Retry full 3D when returning from a cut, instead of carrying a
    // timelimited Canvas fallback or a shadowless retry into the new view.
    if(mode==="auto"&&!lost){
      useFallback(false);
      if(changedCamera)scene.shadowsEnabled=world.shadows;
      retried=false;
      scene.resetCachedMaterial();
      view.getViewMatrix(true);
      view.getProjectionMatrix(true);
    }
    armFrameCheck();
  }
  if(compatible){
    paintCompatibility(view,film);
    if(mode==="canvas"||lost||performance.now()<nextCheck)return;
  }
  try {
    // First-load shader variants are linked before input/time advance.
    // Subsequent weather/lighting changes reuse the warmed effect cache.
    if(mode==="auto"&&!lost&&!compatible){
      const progress=precompileFrameShaders(film?"film":"game",view,performance.now());
      if(!progress.done){
        ready=false;
        armedAt=performance.now();
        setStatus("Компиляция шейдеров · "+(progress.completed+progress.failed)+" / "+progress.total,"warming",true);
        return;
      }
    }
    // Don't retain a previous camera's postprocess when preparing new shader
    // permutations. Grain attaches only when the native image is ready.
    updateFilmGrain(view,engine,graphics.active,film,ready&&!compatible,performance.now()>=nextCheck);
    engine.beginFrame();
    try {
      // The first real renders are the warm-up: they compile exactly the
      // active camera/light/instance variants, not hypothetical materials.
      // The game clock is held by canAdvanceFrame until pixels are present.
      scene.render();
      // A genuinely empty active-mesh set can indicate a runtime scene
      // failure without a context event. Re-arm cheaply only then.
      if(!film&&ready&&!compatible&&scene.getActiveMeshes().length===0)armFrameCheck();
      const now=performance.now();
      if(now>=nextCheck)check(now,sequence);
    } finally {engine.endFrame();}
  } catch(error) {
    if(blackFrames===0||reason==="webgl")console.warn("Dawn: retrying WebGL frame",error);
    warmup(performance.now(),"render-error");
    if(compatible)paintCompatibility(view,film);
  }
}
