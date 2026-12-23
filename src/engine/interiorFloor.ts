import { stairLane } from "./stairPlan";
import type { SurfaceFamily } from "../config/pbrSurfaces";

export type FloorFinish = "timber" | "tile" | "concrete";
export type FloorPanel = {x:number; z:number; w:number; d:number; y:number; h:number; color:number; surface:SurfaceFamily};
const styles = {
  timber: {base:0x735a48, tones:[0x987353,0x927057,0xa27d5c,0x9b7856], width:.62, depth:2.9, joint:.018, surface:"wood"},
  tile: {base:0x817c70, tones:[0xb6ad97,0xb0a891,0xbdb49e,0xb8b19e], width:1.04, depth:1.04, joint:.023, surface:"concrete"},
  concrete: {base:0x706e68, tones:[0x96948a,0x918e85,0x9a988e,0x929087], width:2.5,depth:2.8,joint:.023,surface:"concrete"},
} as const;
export function siteFloorFinish(kind:number,office=false):FloorFinish {
  if(office||kind===2||kind===11||kind===12||kind===16)return "tile";
  if([14,15,7,10].includes(kind))return "timber";
  return "concrete";
}
export function infillFloorFinish(kind:string):FloorFinish {
  return kind==="rowhouse"?"timber":kind==="shop"||kind==="civic"?"tile":"concrete";
}

// The continuous supporting slab is never removed under a visible seam.
// First storeys sit on the prepared zero-height foundation, above the
// exterior pavement overlays. Upper storeys preserve the existing height
// and stairwell, including the alternating opening on each flight.
export function interiorFloor(w:number,d:number,floor:number,finish:FloorFinish,storey=2.8):FloorPanel[] {
  const s=styles[finish], a=w/2,b=d/2, level=storey*(floor-1), top=level+(floor===1?.065:0);
  const rectangles: number[][]=[];
  if(floor===1)rectangles.push([-a,a,-b,b]);
  else {
    const hole=stairLane(floor-1),left=Math.max(-a,hole-.73),right=Math.min(a,hole+.73),end=Math.min(b,4);
    rectangles.push([-a,a,-b,0],[-a,a,end,b],[-a,left,0,end],[right,a,0,end]);
  }
  const out:FloorPanel[]=[];
  for(const [l,r,n,f] of rectangles){
    const width=r-l,depth=f-n;if(width<=0||depth<=0)continue;
    out.push({x:(l+r)/2,z:(n+f)/2,w:width,d:depth,y:top-.102,h:.18,color:s.base,surface:s.surface});
    const columns=Math.min(24,Math.ceil(width/s.width)),rows=Math.min(24,Math.ceil(depth/s.depth));
    const dx=width/columns,dz=depth/rows;
    for(let i=0;i<columns;i++)for(let j=0;j<rows;j++){
      // Small, deterministic pigment changes, no regular checkerboard.
      let shade=Math.imul(i+3,0x45d9f3b)^Math.imul(j+13,0x27d4eb2d)^Math.imul(floor,0x119de1f3);
      shade=Math.imul(shade^(shade>>>16),0x45d9f3b);
      const color=s.tones[(shade^(shade>>>15))&3];
      const gap=Math.min(s.joint,dx*.14,dz*.14);
      out.push({x:l+(i+.5)*dx,z:n+(j+.5)*dz,w:dx-gap,d:dz-gap,y:top-.006,h:.012,color,surface:s.surface});
    }
  }
  return out;
}
