/** Dawn Next: readable, painterly material response at the actual gameplay
 * zoom. Art detail is world-space; it is not a full-screen blur. */
export const artDirection = {
  groundDetail: .68,
  hardSurfaceDetail: .62,
  foliageDetail: .64,
  soilCreviceContrast: .54,
  soilNormal: .64,
  turfNormal: .69,
  mineralNormal: .74,
  entityLightBands: .28,
  entityPigmentBands: .28,
} as const;

/** Compress baked pigment contrast towards a shared neutral leaf pigment.
 * Preserve the alpha silhouette, plant shape, species and light response. */
export function foliagePigment(tone:number, pivot=211) {
  return Math.round(Math.max(0,Math.min(255,pivot+(tone-pivot)*artDirection.foliageDetail)));
}

/** Preserve large features but prevent unresolved texture texels from
 * flickering at gameplay distances. Same law used by the GLSL material. */
export function detailVisibility(footprint:number) {
  const x=Math.max(0,Math.min(1,(footprint-.018)/(.11-.018)));
  return 1-x*x*(3-2*x);
}
export const artDetailGLSL=/* glsl */`
  float dawnDetailVisibility(vec2 uv) {
    float footprint=max(length(dFdx(uv)),length(dFdy(uv)));
    return 1.-smoothstep(.018,.11,footprint);
  }
`;
