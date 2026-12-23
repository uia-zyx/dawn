import { artDirection } from "../config/artDirection";
import type { UrbanSurface } from "./region";
import type { StreetPatch } from "./streetSurfaces";

// For sealed ground only: y of dawnSurface carries a subtype when z=1.
// z=0 remains natural terrain and uses y for rough/snow as before.
export const citySurface = {
  asphalt: .16, deck: .35, slab: .56, paving: .75, paint: .96,
} as const;
export const urbanSurfaceWeights=(subtype:number):[number,number,number,number]=>[0,subtype,1,0];
type StreetTint = { tint:number; subtype:number };
export const streetMaterial: Record<StreetPatch["kind"],StreetTint> = {
  asphalt: {tint:0x454b50,subtype:citySurface.asphalt},
  deck: {tint:0x626e72,subtype:citySurface.deck},
  pavement: {tint:0xa2a093,subtype:citySurface.slab},
  curb: {tint:0xbab5a5,subtype:citySurface.slab},
  seam: {tint:0x827c72,subtype:citySurface.slab},
  bridgeEdge: {tint:0xa3a99d,subtype:citySurface.deck},
  line: {tint:0xd9bf82,subtype:citySurface.paint},
  zebra: {tint:0xdbd1bd,subtype:citySurface.paint},
  joint: {tint:0xbfb8a4,subtype:citySurface.paint},
};
export function citySurfaceSubtype(surface:UrbanSurface|undefined) {
  switch(surface){
    case "asphalt": case "crossing": return citySurface.asphalt;
    case "sidewalk": return citySurface.slab;
    case "courtyard": case "parkPath": case "plaza": case "promenade": return citySurface.paving;
    default:return 0;
  }
}
export const urbanGroundGLSL=/* glsl */`
  // Distinct mineral atlas channels. The second sample is rotated and
  // differently scaled, breaking periodic motifs at gameplay zoom.
  float dawnUrbanToning(vec2 p,vec2 unwarped,float type,float wet){
    vec3 fine=texture2D(dawnMineralMap,dawnRotate(p)*.89).rgb;
    vec3 coarse=texture2D(dawnMineralMap,dawnRotate(p)*.19+vec2(.19,.67)).rgb;
    float asphalt=smoothstep(.025,.12,type)*(1.-smoothstep(.24,.38,type));
    float stone=smoothstep(.40,.54,type)*(1.-smoothstep(.84,.91,type));
    float deck=smoothstep(.23,.335,type)*(1.-smoothstep(.39,.50,type));
    float paint=smoothstep(.89,.96,type);
    float plaza=smoothstep(.65,.74,type);
    // Only actual small paving stones have joints. Large cast concrete
    // slabs and asphalt never inherit a grid. Existing curb/slab joints
    // are modeled by streetPatches and do not need a second shader grid.
    vec2 grid=unwarped/vec2(.76,.49);
    grid.x+=mod(floor(grid.y),2.)*.5;
    vec2 edges=min(fract(grid),1.-fract(grid));
    vec2 aa=clamp(fwidth(grid),vec2(.009),vec2(.14));
    float joints=max(1.-smoothstep(.012,.012+aa.x,edges.x),
                     1.-smoothstep(.012,.012+aa.y,edges.y));
    float concrete=((fine.g-.5)*.23+(coarse.g-.5)*.20)*${artDirection.hardSurfaceDetail}-joints*plaza*.045;
    float road=((fine.b-.5)*.34+(coarse.b-.5)*.20)*${artDirection.hardSurfaceDetail}-wet*.11;
    return asphalt*road+stone*concrete+deck*((fine.g-.5)*.20+(coarse.g-.5)*.15)
      +paint*((fine.b-.5)*.22);
  }
`;
export const urbanGroundDiffuseGLSL=/* glsl */`
  if(sealed>.015)baseColor.rgb*=1.+sealed*dawnUrbanToning(point,vPositionW.xz,cover.y,dawnSurfaceParams.y);
`;
