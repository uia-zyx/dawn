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
