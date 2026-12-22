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
  // Both pore and broad noise are supplied by the existing shared
  // environment texture; no extra texture reads or object draw calls.
  float dawnUrbanToning(vec2 p,float type,float pore,float broad,float wet){
    float asphalt = smoothstep(.025,.12,type)*(1.-smoothstep(.24,.38,type));
    float stone = smoothstep(.40,.54,type)*(1.-smoothstep(.84,.91,type));
    float deck = smoothstep(.23,.335,type)*(1.-smoothstep(.39,.50,type));
    float paint = smoothstep(.89,.96,type);
    float plaza = smoothstep(.60,.72,type);
    vec2 grid = p / mix(vec2(1.81,1.81),vec2(.73,.48),plaza);
    if(plaza>.5) grid.x += mod(floor(grid.y),2.)*.5;
    vec2 edges = min(fract(grid),1.-fract(grid));
    vec2 aa = clamp(fwidth(grid),vec2(.014),vec2(.20));
    float joints = max(1.-smoothstep(.019,.019+aa.x,edges.x),
                       1.-smoothstep(.019,.019+aa.y,edges.y));
    float concrete = (pore-.5)*.11 + (broad-.5)*.11 - joints*.10;
    float road = (pore-.5)*.25 + (broad-.5)*.14 - wet*.11;
    float painted = (pore-.5)*.095;
    return asphalt*road + stone*concrete + deck*((pore-.5)*.15+(broad-.5)*.07)
           + paint*painted;
  }
`;
export const urbanGroundDiffuseGLSL=/* glsl */`
  baseColor.rgb *= 1. + sealed*dawnUrbanToning(point,cover.y,grain.b,dawnMottle,dawnSurfaceParams.y);
`;
