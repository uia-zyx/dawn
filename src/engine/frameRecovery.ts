// WebGL may keep linking new PBR permutations for seconds after a camera,
// lighting or context change. A clear backbuffer alone is not a GPU failure.
export const recoveryLimits = {
  graceMs: 6500,
  pendingMs: 14000,
  minimumSamples: 4,
  reducedShadowMs: 5500,
  recoveryProbeMs: 900,
  readbackMs: 1600,
};
export function nextFrameRecovery(
  elapsed:number, blankSamples:number, pendingShaders:boolean,
  shadows:boolean, shadowRetried:boolean
):"warm"|"retry-shadows"|"canvas" {
  if(blankSamples<recoveryLimits.minimumSamples)return "warm";
  const grace=shadowRetried?recoveryLimits.reducedShadowMs:
    pendingShaders?recoveryLimits.pendingMs:recoveryLimits.graceMs;
  if(elapsed<grace)return "warm";
  return shadows&&!shadowRetried?"retry-shadows":"canvas";
}

/** Drivers may never resolve a GPU buffer map after a device/visibility
 * transition. Bound the wait; the caller must still suppress concurrent
 * readbacks until the original GPU request actually settles. */
export function boundedReadback<T>(result:Promise<T>, timeoutMs=recoveryLimits.readbackMs):Promise<T>{
  return new Promise<T>((resolve,reject)=>{
    const timer=setTimeout(()=>reject(new Error("GPU frame readback timed out")),timeoutMs);
    result.then(value=>{clearTimeout(timer);resolve(value);},error=>{clearTimeout(timer);reject(error);});
  });
}
