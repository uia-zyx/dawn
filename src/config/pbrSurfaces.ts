/** Linear BRDF parameters, not colour substitutions. */
export type SurfaceFamily="concrete"|"stone"|"brick"|"wood"|"metal"|"paintedMetal"|"glass"|"fabric"|"rubber"|"soil"|"plastic";
type Spec = readonly [roughness:number,metallic:number,microRelief:number,weatherResponse:number];
export const surfaceSpecs:Record<SurfaceFamily,Spec>={
  concrete:[.84,.0,.040,.30],
  stone:[.78,.0,.066,.30],
  brick:[.88,.0,.036,.24],
  wood:[.73,0,.032,.24],
  metal:[.38,.83,.009,.38],
  paintedMetal:[.43,.07,.008,.42],
  glass:[.14,0,.001,.12],
  fabric:[.91,0,.012,.07],
  rubber:[.96,0,.017,.09],
  soil:[.95,0,.055,.20],
  plastic:[.58,0,.006,.14],
};
export function vehicleSurface(tag:string):SurfaceFamily{
  const k=tag.toLowerCase();
  // A glass-adjacent seal or mirror housing is not a reflective pane.
  // Match these authored trim tags before the broader glazing names.
  if(k==="sideglassseal"||k==="windshieldseal"||k==="rearglassseal")return "rubber";
  if(k==="mirror"||k==="mirrorarm")return "plastic";
  if(/glass|windshield|mirror|lens/.test(k))return "glass";
  if(/seat|dashboard/.test(k))return "fabric";
  if(/tire|rubber|sill|seal/.test(k))return "rubber";
  if(/engine|member|handle|rim|hub|rib|metal|rail|bumper|exhaust|grille|guard/.test(k))return "metal";
  if(/mud|dirt|rust|ash|soot/.test(k))return "soil";
  return "paintedMetal";
}
// Older scene authors specify only a palette/volume. Semantic callers can
// choose the family explicitly. This fallback isolates common facade,
 // window, plank, steel and fabric shapes without any extra draw batches.
export function inferSurface(color:number,w:number,h:number,d:number):SurfaceFamily{
  const r=(color>>16)&255,g=(color>>8)&255,b=color&255;
  const max=Math.max(r,g,b),min=Math.min(r,g,b),spread=max-min,thin=Math.min(w,h,d);
  if(thin<.18&&b>r*1.14&&b>g*.96&&b<195&&r<135)return "glass";
  if(max<53)return "rubber";
  if(thin<.13&&spread<23&&max>100)return "metal";
  if(Math.max(w,h,d)<.75&&thin>.10)return "fabric";
  if(r>g*1.20&&g>b*1.14)return thin<.30?"wood":"brick";
  if(r>g*1.04&&g>b*1.07&&thin<.30)return "wood";
  if(spread<32&&thin<.29&&max<146)return "metal";
  return "concrete";
}

const clamp01=(v:number)=>Math.max(0,Math.min(1,v));
const smoothstep=(a:number,b:number,v:number)=>{
  const t=clamp01((v-a)/(b-a));return t*t*(3-2*t);
};
/** World-surface weather and roughness filtering. A roof gathers more rain
 * than an underside; glazed surfaces absorb little while porous stone
 * darkens. At distance unresolved micro-facets widen the specular lobe
 * instead of turning a wet roof or car into a sparkling mirror.
 * Parameters remain per-instance: no new textures, batches or passes. */
export const materialResponseCoefficients={
  mist:.16,roughWet:.54,minimumRoughness:.12,
  variance:1.75,glossVariance:.012,
  poreDark:.20,cleanDark:.028,
  footprintBegin:.018,footprintEnd:.11,
} as const;
const q=materialResponseCoefficients;
export function materialResponse(spec:Spec,wetness:number,normalY:number,footprint:number){
  const [dry,metal,relief,response]=spec;
  const wet=clamp01(wetness)*(q.mist+(1-q.mist)*smoothstep(-.05,.86,normalY));
  const visibility=1-smoothstep(q.footprintBegin,q.footprintEnd,Math.max(0,footprint));
  const smooth=Math.max(q.minimumRoughness,dry-response*wet*q.roughWet);
  const variance=(1-visibility)*(relief*q.variance+q.glossVariance*(1-dry));
  const roughness=Math.min(.99,Math.sqrt(smooth*smooth+variance));
  const pores=smoothstep(.011,.042,relief)*(1-.9*metal);
  const absorption=1-wet*(q.cleanDark+q.poreDark*pores);
  return {roughness,metallic:metal,absorption,normalStrength:visibility*(1-.31*wet),wet};
}
// Same equations and coefficients as the audited pure materialResponse.
// Shader returns roughness, linear albedo transmission and micro-normal strength.
export const materialResponseGLSL=/* glsl */`
  vec3 dawnMaterialResponse(vec4 spec,float wetness,float normalY,float footprint){
    float wet=clamp(wetness,0.,1.)*(${q.mist}+${1-q.mist}*smoothstep(-.05,.86,normalY));
    float visibility=1.-smoothstep(${q.footprintBegin},${q.footprintEnd},max(0.,footprint));
    float smoothR=max(${q.minimumRoughness},spec.x-spec.w*wet*${q.roughWet});
    float variance=(1.-visibility)*(spec.z*${q.variance}+${q.glossVariance}*(1.-spec.x));
    float roughness=min(.99,sqrt(smoothR*smoothR+variance));
    float pores=smoothstep(.011,.042,spec.z)*(1.-.9*spec.y);
    float absorption=1.-wet*(${q.cleanDark}+${q.poreDark}*pores);
    return vec3(roughness,absorption,visibility*(1.-.31*wet));
  }
`;
