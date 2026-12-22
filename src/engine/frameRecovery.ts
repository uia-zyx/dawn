// WebGL may keep linking new PBR permutations for seconds after a camera,
// lighting or context change. A clear backbuffer alone is not a GPU failure.
export const recoveryLimits = {
  graceMs: 6500,
  pendingMs: 14000,
  minimumSamples: 4,
  reducedShadowMs: 5500,
  recoveryProbeMs: 900,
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
