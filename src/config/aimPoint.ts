/** A single screen-space coordinate is shared by the visible dot and aim.
 * Clamp to the viewport so the dot cannot vanish outside the game area. */
export function clampAimPoint(x:number,y:number,width:number,height:number){
 const w=Math.max(1,width),h=Math.max(1,height);
 const safe=(n:number,v:number)=>Number.isFinite(n)?Math.min(Math.max(0,n),v):v*.5;
 return{x:safe(x,w),y:safe(y,h)};
}
