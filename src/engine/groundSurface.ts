import {naturalGroundRelief} from "../config/groundRelief";
import {seedKey,fieldCell,fieldInCell,containsField,arable,fieldRidge,type Field} from "./scenery";
import { introCampGround } from "./episodeLayout";
import { sites, terrain, townDistrictAt, heights, cell } from "./region";
import {sectorSpan} from "./villagePlan";
import {civicEdgeClearance} from "./urbanPlan";
import {infillInBounds,type Infill} from "./urbanInfill";
import {presentInfill} from "./infillPresence";
import { world } from "./state";
import { gradeWidth, surfaceHeight } from "./groundProfile";

let cachedSeed="",cachedKey=0;
const fields=new Map<string,Field|undefined>();
/** Query only local physical building rectangles. Sector boundaries are
 * included on both sides so the shared mesh vertex never depends on which
 * chunk supplied it. The caller expands by the same height-based feather. */
export function infillFoundationPlots(minX:number,maxX:number,minZ:number,maxZ:number):Infill[]{
  const out:Infill[]=[];
  // The maximum infill half-width/depth is below 16 m. A footprint on the
  // adjacent sector can overlap the requested bounds--include its index.
  for(let a=Math.round((minX-16)/sectorSpan);a<=Math.round((maxX+16)/sectorSpan);a++)for(let b=Math.round((minZ-16)/sectorSpan);b<=Math.round((maxZ+16)/sectorSpan);b++){
    const district=townDistrictAt(a*sectorSpan,b*sectorSpan);
    if(district?.infill)for(const p of infillInBounds(district.infill,minX,maxX,minZ,maxZ))if(presentInfill(p))out.push(p);
  }
  return out;
}
export function authoredGroundHeight(
  x: number,
  z: number,
  t = terrain(x, z),
  plots = sites,
  infillPads?:readonly Infill[],
) {
  const limit = gradeWidth(t.h) + 4;
  let gap = limit,
    strip = false;
  for (const p of plots) {
    const dx = Math.abs(p.x - x),
      dz = Math.abs(p.z - z);
    if (p.kind === 0 && t.edge > 0.6) {
      // The eight-metre runway deck remains level. Its old boolean cut
      // ended abruptly at the painted edge and left metre-high lips where
      // the adjoining natural hill began. Feather only the shoulder, using
      // the same height-dependent grading as building pads. The +4 cancels
      // surfaceHeight's building setback: the transition starts at the deck.
      const runwayGap = Math.max(Math.abs(x - p.x - 14) - 4, dz - 35);
      if (runwayGap < 0) strip = true;
      gap = Math.min(gap, runwayGap + 4);
    }
    const d = Math.max(dx, dz) - p.radius;
    if (d < gap) gap = d;
  }
  // Ordinary city buildings have long had a flat footprint and a smooth
  // grade. Peripheral infill uses the same clearance around its *rectangle*,
  // not a circumscribing square, and does not flatten public parks/lots.
  if(gap>4&&!strip&&t.edge>=0&&(!t.surface||t.surface==="park"||t.h!==0)){
    for(const p of infillPads??infillFoundationPlots(x-limit,x+limit,z-limit,z+limit)){
      const d=Math.max(Math.abs(p.x-x)-p.w*.5,Math.abs(p.z-z)-p.d*.5);
      if(d<gap)gap=d;
    }
  }
  // A true paved metro block used to meet an omitted neighbouring block
  // at a binary height boundary. Feather the natural side only; the flat
  // civic deck, authored foundations, road beds, parks and wetlands retain
  // their existing geometry and the same rendering/physics lattice.
  if(gap>4&&!strip&&t.urban&&!t.surface&&t.edge>2&&t.road>4.2&&t.h>0){
    const district=townDistrictAt(x,z);
    if(district)gap=Math.min(gap,civicEdgeClearance(district,x,z,limit-4)+4);
  }
  const camp =
    world.episode && world.episode.step >= 2 ? introCampGround(x, z) : 0;
  if(cachedSeed!==world.seed){cachedSeed=world.seed;cachedKey=seedKey(world.seed);fields.clear();}
  let ridge=0;
  if(!strip&&arable(t)&&gap>7&&camp<.1){
    const a=Math.floor(x/fieldCell),b=Math.floor(z/fieldCell),key=a+","+b;
    if(!fields.has(key)){if(fields.size>=64)fields.delete(fields.keys().next().value!);fields.set(key,fieldInCell(cachedKey,a,b));}
    const field=containsField(fields.get(key),x,z);if(field)ridge=fieldRidge(field,x,z)*Math.min(1,(gap-7)/3);
  }
  return surfaceHeight(t,gap,camp,strip)+naturalGroundRelief(cachedKey,x,z,t,gap,camp,strip)+ridge;
}

const slopedPublicLots=new WeakMap<Infill,boolean>();
/** Use the same undeformed grade for both owners of a split lot. Flat
 * lots retain their cheap existing box; only raised peripheral ground
 * needs a terrain-conforming surface. Cache by generated plot identity. */
export function publicLotNeedsDrape(p:Infill){
  const saved=slopedPublicLots.get(p);if(saved!==undefined)return saved;
  let raised=false;
  for(let x=Math.floor(p.x-p.w*.5);x<=Math.ceil(p.x+p.w*.5)&&!raised;x++)
    for(let z=Math.floor(p.z-p.d*.5);z<=Math.ceil(p.z+p.d*.5);z++){
      const h=heights.get(cell(x,z))??authoredGroundHeight(x,z);
      if(Math.abs(h)>.085){raised=true;break;}
    }
  slopedPublicLots.set(p,raised);return raised;
}
