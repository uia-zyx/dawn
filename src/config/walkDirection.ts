import type {Point} from "../engine/types";

// W/S act along the heading; A/D are perpendicular. Preserve the last
// meaningful heading at the hero's feet instead of flipping on tiny jitter.
export function cursorHeading(player:Point,target:Point,previous:number) {
  const x=target.x-player.x,z=target.z-player.z;
  return Math.hypot(x,z)>.16?Math.atan2(x,z):previous;
}
export function walkDirection(side:number,forward:number,angle:number,relative=true):Point {
  const n=Math.hypot(side,forward);
  if(!n)return {x:0,z:0};
  side/=n;forward/=n;
  if(!relative)return {x:side,z:-forward};
  const s=Math.sin(angle),c=Math.cos(angle);
  // Forward angle 0 points toward +Z and the world's visible right is
  // therefore -X when facing +Z (the bottom of the screen).
  return {x:forward*s-side*c,z:forward*c+side*s};
}
