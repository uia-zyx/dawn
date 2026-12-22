import type {Point} from "../engine/types";

// W/S act along the heading; A/D are perpendicular. Preserve the last
// meaningful heading at the hero's feet instead of flipping on tiny jitter.
export function cursorHeading(player:Point,target:Point,previous:number) {
  const x=target.x-player.x,z=target.z-player.z;
  return Math.hypot(x,z)>.16?Math.atan2(x,z):previous;
}
export type WalkMode="hybrid"|"cursor"|"world";
export function walkDirection(side:number,forward:number,angle:number,relative:boolean|WalkMode=true):Point {
  const n=Math.hypot(side,forward);
  if(!n)return {x:0,z:0};
  if(relative==="hybrid"){
    // The cursor controls forward/back only. On-screen A/D never swap.
    const x=forward*Math.sin(angle)+side,z=forward*Math.cos(angle);
    const scale=Math.max(1,Math.hypot(x,z));
    return {x:x/scale,z:z/scale};
  }
  side/=n;forward/=n;
  if(!relative||relative==="world")return {x:side,z:-forward};
  const s=Math.sin(angle),c=Math.cos(angle);
  // Forward angle 0 points toward +Z and the world's visible right is
  // therefore -X when facing +Z (the bottom of the screen).
  return {x:forward*s-side*c,z:forward*c+side*s};
}
