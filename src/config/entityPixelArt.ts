/** Artistic texel size is in metres, not framebuffer pixels.
 * It remains attached to articulated body parts and moving vehicles. */
export const entityPixelProfiles={
  none:{kind:0,metres:0},
  human:{kind:1,metres:.065},
  vehicle:{kind:2,metres:.115},
} as const;
export type EntityPixelStyle=keyof typeof entityPixelProfiles;
export function entityPixelStyle(entity:object):EntityPixelStyle{
  if("fuel" in entity||"vehicleVisual" in entity)return "vehicle";
  if("hp" in entity&&"step" in entity)return "human";
  return "none";
}
