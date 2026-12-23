/** Geometry-local ambient occlusion: an approximation to diffuse visibility
 * under a tuft, not a directional shadow or a screen-space pass. The AO
 * field is a reusable CPU scratch grid, evaluated once per plant rebuild.
 * Each vertex packs its occlusion into the already bound dawnSurface.w.
 */
export type AoCard={x:number;z:number;width:number;height:number;tilt:number;tile:number};
const clamp=(x:number)=>Math.max(0,Math.min(1,x));
export const aoGridSide=34; // 32m chunk, plus a one-cell edge
export const grassOcclusionBudget={minimumVisibility:.54,combinedMinimum:.36} as const;
export const standingTile=(tile:number)=>tile===2||tile===3||tile===8||tile===11;
export function grassAoMass(p:AoCard){
 if(p.tile<2||p.tile===12||p.tile===15)return 0;
 // Thin flat leaf carpets and flattened grass shelter less sky than
 // a live standing tuft. Width/height are in metres, not texels.
 return Math.min(1.65,p.width*p.height*(standingTile(p.tile)&&Math.abs(p.tilt)>.22?.82:.30));
}
export function bakeGrassAo(cards:readonly AoCard[],x0:number,z0:number,grid:Float32Array){
 grid.fill(0);
 for(const p of cards){
  const i=Math.floor(p.x-x0)+1,j=Math.floor(p.z-z0)+1;
  if(i<0||i>=aoGridSide||j<0||j>=aoGridSide)continue;
  grid[i*aoGridSide+j]+=grassAoMass(p);
 }
 // If an adjacent chunk has not been streamed, extend the nearest interior
 // value into its one-cell halo. Avoid a bright square seam at chunk edges.
 for(let k=1;k<aoGridSide-1;k++){
  if(grid[k]===0)grid[k]=grid[aoGridSide+k];
  const far=(aoGridSide-1)*aoGridSide+k;
  if(grid[far]===0)grid[far]=grid[far-aoGridSide];
  if(grid[k*aoGridSide]===0)grid[k*aoGridSide]=grid[k*aoGridSide+1];
  if(grid[k*aoGridSide+aoGridSide-1]===0)grid[k*aoGridSide+aoGridSide-1]=grid[k*aoGridSide+aoGridSide-2];
 }
}
export function grassAoDensity(grid:Float32Array,x:number,z:number,x0:number,z0:number){
 const i=Math.max(1,Math.min(aoGridSide-2,Math.floor(x-x0)+1));
 const j=Math.max(1,Math.min(aoGridSide-2,Math.floor(z-z0)+1));
 const k=i*aoGridSide+j;
 // Five CPU neighbours only, not five texture reads per rendered blade.
 const mass=grid[k]*.56+(grid[k-1]+grid[k+1]+grid[k-aoGridSide]+grid[k+aoGridSide])*.11;
 return clamp(mass/(.70+mass));
}
/** Ambient visibility at a root or canopy point. Root depth falls
 * continuously along the blade; foliage tips retain sky illumination. */
export function foliageVisibility(tile:number,tilt:number,rise:number,density:number,centre=false){
 const h=clamp(rise),d=clamp(density);
 let amount=0;
 if(tile<2)amount=centre?.24:.09+.10*(1-h);
 else if(tile===12||tile===15)amount=.06+.06*d;
 else if(standingTile(tile)&&Math.abs(tilt)>.22){
  const root=1-h;amount=.04+(.20+.27*d)*root*root;
 }else amount=.095+.18*d;
 return Math.max(grassOcclusionBudget.minimumVisibility,1-amount);
}
/** w=0 identifies woody geometry / airborne leaves; card w=1+occlusion.
 * Decode card flags independently so AO cannot attenuate local direct light. */
export const packCardAO=(visibility:number)=>1+1-clamp(visibility);
export const unpackCardAO=(packed:number)=>1-clamp(packed-1);
export const combineAO=(contact:number,material:number,enabled=true)=>
 enabled?Math.max(grassOcclusionBudget.combinedMinimum,clamp(contact)*clamp(material)):1;
export const materialTerrainAO=(turf:number,bladeHeight:number,soil:number,soilHeight:number,snow:number,burn:number)=>
 1-(clamp(turf)*(.06+.16*(1-clamp(bladeHeight)))+clamp(soil)*.12*(1-clamp(soilHeight)))*(1-clamp(snow))*(1-clamp(burn)*.45);
