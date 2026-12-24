import {tireTrackDepth} from "./tireTracks";
import { roadCutAt } from "./roadCutGrid";
import { featherGrade } from "./groundProfile";
import { amenityGround } from "./cityAmenities";
import { compoundNames, placeCompound, type CompoundKind } from "./compoundPlan";
import { authoredPath } from "./authoredDistrict";
import { cityBlockAt, cityClass, cityPark, cityStreetCrossing, localCityRoadDistance, planCity, roadBuckets, type CityPlan, type CityStreet, type Landmark, type UrbanClass } from "./urbanPlan";
import { rutAt } from "./ruts";
import { zones } from "../config/anomalies";
import { createNoise2D } from "simplex-noise";
import seedrandom from "seedrandom";
import { dist, clamp } from "./math";
import type { Point, RoadDecal } from "./types";
import { route } from "../config/route";
import { curve, hubAt as sectorHub, planExpedition, type Mission } from "../config/expedition";
import { planVillage, sectorSpan, type Village } from "./villagePlan";
import { seedKey } from "./scenery";
import { buildingCellSize } from "../config/polish";
import { makeSiteIndex } from "./siteIndex";
import { infrastructureTypes, planInfrastructure, spanCables, type Cable, type InfrastructureKind, type Pole, type Span } from "./infrastructurePlan";
import { campBasin, campFootpath, campRim, expeditionMassif, massifsForSeed, mountainRelief, smooth, withinMassif, type MountainRange } from "./massifs";

export type Site = Point & {
  name: string;
  kind: number;
  radius: number;
  floors: number;
  village?: string;
  access?: Point[];
  urban?: UrbanClass;
  landmark?: Landmark;
  infrastructure?: InfrastructureKind;
  compound?: CompoundKind;
};
export const sites: Site[] = [];
export const powerDistricts = new Map<string,{poles:Pole[];spans:Span[];cables:Map<string,Cable[]>}>();
const utilityCell=(x:number,z:number)=>Math.floor(x/32)+","+Math.floor(z/32);
function bucketCables(spans:Span[]) {
  const cells=new Map<string,Cable[]>();
  for(const span of spans)for(const cable of spanCables(span)){
    const key=utilityCell((cable.a.x+cable.b.x)/2,(cable.a.z+cable.b.z)/2);
    const here=cells.get(key);
    if(here)here.push(cable);else cells.set(key,[cable]);
  }
  return cells;
}
export function powerAt(cx:number,cz:number){
  const x = cx*32+16,z = cz*32+16;
  const a = Math.round(x/sectorSpan), b = Math.round(z/sectorSpan);
  const poles = new Map<string,Pole>(), cables:Cable[]=[];
  for(let i=a-1;i<=a+1;i++)for(let j=b-1;j<=b+1;j++){
    const power=powerDistricts.get(i+","+j); if(!power)continue;
    for(const p of power.poles)if(Math.abs(p.x-x)<18&&Math.abs(p.z-z)<18)
      poles.set(p.x+":"+p.z,p);
    cables.push(...(power.cables.get(cx+","+cz)??[]));
  }
  return {poles:[...poles.values()],cables};
}
export const urbanDistricts=new Map<string,CityPlan>();
const urbanStreetIndex=new Map<string,Map<string,CityStreet[]>>();
export const townDistrictAt=(x:number,z:number)=>urbanDistricts.get(Math.round(x/sectorSpan)+","+Math.round(z/sectorSpan));
export const villages = new Map<string,Village>();
export function villageAround(p:Point) {
  const x=Math.round(p.x/sectorSpan),z=Math.round(p.z/sectorSpan);
  return villages.get(x+","+z);
}
const indexedSites = makeSiteIndex<Site>(buildingCellSize);
export const atBuilding = (p: Point, margin = 0) =>
  Number.isFinite(margin)&&margin<=16 ? indexedSites.find(p,margin) : sites.find(
    (s) => Math.max(Math.abs(p.x - s.x), Math.abs(p.z - s.z)) <= s.radius + margin,
  );
export const ruinKey = (s: Site) => "ruin:" + s.x + ":" + s.z;
export const roads: Point[] = [];
export const excavated = new Map<string, number>();
const districts = [
  "Северный",
  "Речной",
  "Горный",
  "Полевой",
  "Озёрный",
  "Лесной",
  "Дальний",
  "Южный",
  "Западный",
  "Восточный",
  "Старый",
  "Новый",
];
const kinds = [
  "Аэродром",
  "Радиоцентр",
  "Медпункт",
  "Бункер",
  "Гараж",
  "Склад",
  "Маяк",
  "Лесопилка",
  "Ангар",
  "Блокпост",
  "Метеопост",
  "Рынок",
  "АЗС",
  "АЭС",
  "Жилой дом",
  "Общежитие",
  "Гостиница",
];
const paths = new Map<string, Point[]>();
// Metadata follows the existing point lifetime: no second spatial index or
// global decal array. A path owns the phase and tangent, never a render chunk.
const roadPaint = new WeakMap<Point,RoadDecal>();
export function legacyRoadPaint(x0:number,z0:number,x1:number,z1:number){
  const found=new Set<Point>(),result:RoadDecal[]=[];
  for(let i=Math.floor((x0-1.3)/16);i<=Math.floor((x1+1.3)/16);i++)
    for(let j=Math.floor((z0-1.3)/16);j<=Math.floor((z1+1.3)/16);j++)
      for(const p of paths.get(i+","+j)??[]){
        if(found.has(p)||p.x<x0-1.3||p.x>x1+1.3||p.z<z0-1.3||p.z>z1+1.3)continue;
        found.add(p);const mark=roadPaint.get(p);if(mark)result.push(mark);
      }
  return result;
}
type GradeSegment={a:Point;b:Point;owner?:LoadedSector};
const gradeRoads=new Map<string,GradeSegment[]>();
const gradeSize=128;
function gradeDistance(x:number,z:number,cap:number){
  let nearest=cap*cap;
  for(let i=Math.floor((x-cap)/gradeSize);i<=Math.floor((x+cap)/gradeSize);i++)
    for(let j=Math.floor((z-cap)/gradeSize);j<=Math.floor((z+cap)/gradeSize);j++)
      for(const {a,b} of gradeRoads.get(i+","+j)??[]){
        const dx=b.x-a.x,dz=b.z-a.z,u=clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1),0,1);
        nearest=Math.min(nearest,(x-a.x-dx*u)**2+(z-a.z-dz*u)**2);
      }
  return Math.sqrt(nearest);
}
type LoadedSector = { a:number; b:number; roads:Point[]; sites:Site[]; cells:Set<string>; grade:Set<string> };
const sectors = new Map<string,LoadedSector>();
export let expedition: Mission[] = [];

const key = (x: number, z: number) =>
  Math.floor(x / 16) + "," + Math.floor(z / 16);
let noise = createNoise2D(seedrandom("dawn"));
function path(a: Point, b: Point, owner?: LoadedSector) {
  const n = Math.max(1, Math.ceil(dist(a, b) / 1.7));
  const size=Math.max(1,Math.ceil(n/10));
  let prev=a;
  for(let i=1;i<=size;i++){
    const next=curve(a,b,i/size,Math.min(10,n*.1)),segment={a:prev,b:next,owner};
    for(let x=Math.floor(Math.min(prev.x,next.x)/gradeSize);x<=Math.floor(Math.max(prev.x,next.x)/gradeSize);x++)
      for(let z=Math.floor(Math.min(prev.z,next.z)/gradeSize);z<=Math.floor(Math.max(prev.z,next.z)/gradeSize);z++){
        const key=x+","+z;
        owner?.grade.add(key);
        if(!gradeRoads.has(key))gradeRoads.set(key,[]);
        gradeRoads.get(key)!.push(segment);
      }
    prev=next;
  }
  for (let i = 0; i <= n; i++) {
    const p = curve(a,b,i/n,Math.min(10,n*.1));
    roads.push(p);
    // Points are already spaced at roughly 1.7 m. Select one per three
    // along the actual road, away from branch endpoints; 2.2 m paint / 5 m
    // spacing is independent of whether the road runs along X, Z or diagonally.
    if(i>=2&&i<=n-2&&i%3===2){
      const lo=curve(a,b,(i-.5)/n,Math.min(10,n*.1)),hi=curve(a,b,(i+.5)/n,Math.min(10,n*.1));
      roadPaint.set(p,{...p,width:.17,length:2.2,angle:Math.atan2(hi.x-lo.x,hi.z-lo.z),color:0xdac483,paint:true});
    }
    owner?.roads.push(p);
    for (let dx = -16; dx <= 16; dx += 16)
      for (let dz = -16; dz <= 16; dz += 16) {
        const k = key(p.x + dx, p.z + dz);
        owner?.cells.add(k);
        if (!paths.has(k)) paths.set(k, []);
        paths.get(k)!.push(p);
      }
  }
}
export function generate(seed: string) {
  regionSeed = seed;
  prologueBasin=undefined;
  prologueBasinActive=false;
  naturalMassif=massifsForSeed(seed);
  campaignMassif=undefined;
  mountainArterials.clear();
  sectors.clear();
  powerDistricts.clear();
  villages.clear();
  urbanDistricts.clear();urbanStreetIndex.clear();
  const rng = seedrandom(seed);
  noise = createNoise2D(rng);
  sites.length = roads.length = 0;
  indexedSites.clear();
  paths.clear();
  gradeRoads.clear();
  expandAround({ x: 0, z: 0 });
  const legacy=sites.filter(s=>!s.urban&&!s.infrastructure&&!s.compound);
  const starts = legacy.filter(
    (s) =>
      s.kind === 4 &&
      !zones.some((q) => dist(q, s) < 42) &&
      shore(s.x - 15, s.z + 7) > 16 &&
      shore(s.x - 15.5, s.z + 16.5) > 4 &&
      shore(s.x - 12.5, s.z + 17.5) > 3 &&
      !legacy.some((q) => q !== s && dist(q, { x: s.x - 15, z: s.z + 10 }) < 22),
  );
  const start =
    starts[Math.floor(rng() * starts.length)] ??
    legacy
      .filter((s) => s.kind === 4)
      .sort((a, b) => shore(b.x - 15, b.z + 11) - shore(a.x - 15, a.z + 11))[0];
  route[0].x = start.x - 15.5;
  route[0].z = start.z + 5.5;
  route[1].x = start.x;
  route[1].z = start.z;
  const stop = route[0];
  path({ x: stop.x, z: stop.z - 12 }, { x: stop.x, z: stop.z + 24 });
  path(stop, { x: start.x, z: start.z + 9 });
  const used = new Set<Point>([start]);
  [2, 1, 6, 9, 5, 10, 3, 8, 0, 2, 11, 1].forEach((kind, i) => {
    const available = legacy.filter(
      (s) => s.kind === kind && !used.has(s) && dist(zones[1], s) > 15,
    );
    const prior = route[i + 1];
    available.sort((a, b) => dist(prior, a) - dist(prior, b));
    const site =
      available[
        Math.floor(rng() * Math.min(i < 3 ? 1 : 3, available.length))
      ] ?? legacy.find((s) => !used.has(s) && s !== legacy[0])!;
    used.add(site);
    route[i + 2].x = site.x;
    route[i + 2].z = site.z;
  });
  const departure=sites.find(s=>s.x===route[12].x&&s.z===route[12].z);
  expedition=planExpedition(seed,route[12],departure?.access);
  const north=expedition.filter(row=>row.chapter===1);
  campaignMassif=expeditionMassif(north[Math.floor(north.length/2)]?.trail??[]);
}
export function shore(x: number, z: number) {
  const main =
    Math.abs(
      z +
        45 +
        noise(x / 165, 31) * 34 * Math.min(1, Math.abs(x) / 90) +
        Math.sin(x * 0.044) * 2,
    ) -
    6 -
    noise(x / 70, 13) * 2;
  const tributary = Math.abs(x - 226 + noise(17, z / 125) * 42) - 4;
  const lake = (0.62 - noise(x / 125 + 23, z / 125)) * 35;
  const fork = (((z + noise(x / 153, 92) * 31) % 510) + 510) % 510;
  const stream = Math.abs(fork - 255) - 5;
  const raw=Math.min(main, tributary, stream, Math.hypot(x, z) < 55 ? 100 : lake);
  const basin=basinAt(x,z);
  if(!basin)return raw;
  // Raised gravel causeway across stream shallows, wide enough to stay on while walking.
  const track=campFootpath(basin,x,z);
  return raw+Math.max(0,2.4-raw)*(1-smooth((track-2.8)/4));
}
function originalRoadDistance(x: number, z: number, list = paths.get(key(x,z))) {
  let best = 256;
  for (const p of list ?? [])
    best = Math.min(best, (x - p.x) ** 2 + (z - p.z) ** 2);
  return Math.sqrt(best);
}
function urbanRoadDistance(x:number,z:number){
  const grid=urbanStreetIndex.get(Math.round(x/sectorSpan)+","+Math.round(z/sectorSpan));
  return grid?localCityRoadDistance(x,z,grid):Infinity;
}
export function roadDistance(x:number,z:number){
  return Math.min(originalRoadDistance(x,z),urbanRoadDistance(x,z));
}
export type UrbanSurface = "asphalt"|"sidewalk"|"park"|"parkPath"|"crossing"|"courtyard"|"plaza"|"promenade";
export function urbanSurface(x:number,z:number,road:number,street=urbanRoadDistance(x,z),edge=shore(x,z)):UrbanSurface|undefined {
  const d=townDistrictAt(x,z);
  if(!d||Math.max(Math.abs(x-d.hub.x),Math.abs(z-d.hub.z))>d.extent)return;
  if(street<5.4&&cityStreetCrossing(d,x,z)&&edge>=0)return "crossing";
  if(street<=3.65)return "asphalt";
  if(edge<0) return road<3.65?"asphalt":undefined;
  if(street<=5.9)return "sidewalk";
  const park=cityPark(d,x,z);
  if(park){
    if(d.authored?.x===park.x&&d.authored.z===park.z)return authoredPath(d.authored,x,z)?"parkPath":"park";
    return (Math.abs(x-park.x)<1.02||Math.abs(z-park.z)<1.02)?"parkPath":"park";
  }
  const block=cityBlockAt(d,x,z);
  // Don't draw the legacy hub's rural radial access tracks over city squares.
  // Keep the outer connectors and wet town banks where the real street ends.
  if(!block||edge<.88){
    if(road<3.65)return "asphalt";
    if(road<5.15)return "sidewalk";
    return;
  }
  if(d.kind==="town"&&edge<19&&road>7&&noise(x/89+4,z/89)>.27)return;
  if(block.park&&(Math.abs(x-block.x)<1.5||Math.abs(z-block.z)<1.5))return "parkPath";
  const yard=block.yard;
  return (yard&&amenityGround(yard,x,z))??block.use;
}
// Set only after the legacy prologue has selected its saved coordinates.
let prologueBasin:ReturnType<typeof campBasin>|undefined;
let prologueBasinActive=false;
export function setCampBasin(basin?:ReturnType<typeof campBasin>,active=false) {
  prologueBasin=basin;
  prologueBasinActive=active;
}
/** Immutable inputs required by a terrain sampling worker. Mutable tracks,
 * ash and excavations are deliberately not transferred as static terrain. */
export function terrainRegionContext(){return {seed:regionSeed,basin:prologueBasin,active:prologueBasinActive};}
export function activateCampBasin() {
  prologueBasinActive=!!prologueBasin;
}
function basinAt(x:number,z:number) {
  return prologueBasinActive&&prologueBasin&&withinMassif(prologueBasin,x,z)?prologueBasin:undefined;
}
let naturalMassif=massifsForSeed("dawn");
let campaignMassif:MountainRange|undefined;
export function mountainAt(x:number,z:number):MountainRange|undefined {
  if(campaignMassif&&withinMassif(campaignMassif,x,z))return campaignMassif;
  const basin=basinAt(x,z);
  if(basin)return basin;
  const candidate=naturalMassif(x,z);
  if(withinMassif(candidate,x,z))return candidate;
}

// Use the same deterministic arterial geometry even in unstreamed atlas chunks.
const mountainArterials=new Map<string,Array<[Point,Point]>>();
function mountainRoadClearance(x:number,z:number) {
  const i=Math.round(x/span),j=Math.round(z/span),id=i+":"+j;
  let links=mountainArterials.get(id);
  if(!links){
    links=[];
    for(let a=i-1;a<=i+1;a++)for(let b=j-1;b<=j+1;b++){
      const origin=hubAt(a,b);
      links.push([origin,hubAt(a+1,b)],[origin,hubAt(a,b+1)]);
    }
    if(mountainArterials.size>=96)mountainArterials.delete(mountainArterials.keys().next().value!);
    mountainArterials.set(id,links);
  }
  let best=450*450;
  for(const [a,b] of links){
    const dx=b.x-a.x,dz=b.z-a.z;
    const t=clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz),0,1);
    const bend=Math.sin(t*Math.PI)*10;
    best=Math.min(best,(x-a.x-dx*t-bend)**2+(z-a.z-dz*t+bend*.42)**2);
  }
  return Math.sqrt(best);
}
export function campClearing(x:number,z:number) {
  const basin=basinAt(x,z);
  return !!basin&&Math.hypot(x-basin.x,z-basin.z)<78;
}
export function terrain(x: number, z: number) {
  const edge = shore(x, z), clearing=campClearing(x,z),
    street=clearing?Infinity:urbanRoadDistance(x,z),
    road = clearing?16:Math.min(originalRoadDistance(x,z),street);
  const district=townDistrictAt(x,z);
  const urban=!!district&&Math.max(Math.abs(x-district.hub.x),Math.abs(z-district.hub.z))<=district.extent+8;
  const surface=clearing?undefined:urbanSurface(x,z,road,street,edge);
  const massif=mountainAt(x,z);
  const patch=noise(x / 6, z / 6) * 0.64 + noise(x / 19 + 38, z / 19) * 0.36;
  const hills= .32+1.93*(.5+.5*noise(x/435,z/435))
    + 2.45*Math.max(0,noise(x/158,z/158))+.37*Math.max(0,noise(x/52,z/52));
  const shoreGrade=smooth((edge-2)/18);
  const rolling=hills*shoreGrade*smooth((road-4)/12)*clamp((Math.hypot(x,z)-36)/30,0,1);
  const basin=massif===prologueBasin?prologueBasin:undefined;
  const track=basin?campFootpath(basin,x,z):Infinity;
  let relief=0;
  if(massif&&edge>2&&!surface){
    if(basin){
      relief=campRim(basin,x,z,track,noise)*shoreGrade*smooth((road-4)/12);
    }else{
      const raw=mountainRelief(massif,x,z,noise);
      const arterial=mountainRoadClearance(x,z);
      const cap=Math.min(196,Math.max(18,raw*2.5+8));
      const access=gradeDistance(x,z,cap);
      // The exact near-road index protects the deck; broad road segments
      // retain the cut all the way up the shoulder instead of ending at 16m.
      const distance=Math.min(access,arterial,road<8?road:Infinity);
      const city=townDistrictAt(x,z);
      const cityGap=city?Math.max(Math.abs(x-city.hub.x),Math.abs(z-city.hub.z))-city.extent:Infinity;
      relief=Math.min(featherGrade(raw,distance-5,190),featherGrade(raw,cityGap,190))*shoreGrade;
    }
  }
  const h=rolling+relief;
  const cold=massif?smooth((h-massif.snowline*.42)/(massif.snowline*1.6)):0;
  const snowline=massif?massif.snowline+noise(x/120,z/120)*7+patch*4:Infinity;
  const wet=(!surface||surface==="park")&&noise(x/89+4,z/89)>.27+cold*.38&&edge<19;
  return {
    edge,
    road,
    street,
    wet,
    surface,
    urban,
    h: surface ? h*(surface==="park"?.23:0) : h,
    cold,
    massif:massif?.name,
    campPath:track<2.8&&!surface&&road>4,
    snowline,
    patch,
    forest:
      noise(x / 65 + 21, z / 65) * 0.75 + noise(x / 15 + 19, z / 15) * 0.25,
  };
}
export const cell = (x: number, z: number) =>
  Math.floor(x) + "," + Math.floor(z);
export const heights = new Map<string, number>();
export function groundCorner(x:number,z:number,fallback=0) {
  const k=cell(x,z);
  return (heights.get(k)??fallback)-(excavated.get(k)??0)-rutAt(x,z);
}
export function elevation(x: number, z: number) {
  const a=Math.floor(x),b=Math.floor(z),u=x-a,v=z-b;
  // The actual land mesh has two planar triangles. At an integer vertex
  // there is only one contributing corner (not four); along the grid edge
  // there are two. Contact shadows sample a 73×73 integer grid on each
  // static bake, and all physics/vehicle queries share this function.
  // Retain the same interpolation order, road cuts and fine tire grooves.
  let height:number;
  if(u===0){
    const nw=groundCorner(a,b);
    height=v===0?nw:nw+v*(groundCorner(a,b+1)-nw);
  }else if(v===0){
    const nw=groundCorner(a,b);
    height=nw+u*(groundCorner(a+1,b)-nw);
  }else if(u+v<=1){
    const nw=groundCorner(a,b);
    height=nw+u*(groundCorner(a+1,b)-nw)+v*(groundCorner(a,b+1)-nw);
  }else{
    const se=groundCorner(a+1,b+1);
    height=se+(1-u)*(groundCorner(a,b+1)-se)+(1-v)*(groundCorner(a+1,b)-se);
  }
  return height-roadCutAt(x,z)-tireTrackDepth(x,z);
}
export function blocked(x: number, z: number) {
  return (
    shore(x, z) < -1 && (roadDistance(x, z) > 3.6 || excavated.has(cell(x, z)))
  );
}

// Districts use independent streams so arriving from the other side yields identical settlements.
let regionSeed = "";
const span = sectorSpan;
// Reserve both incoming and outgoing arterial roads before placing buildings.
// This test is local and never depends on which neighbours are loaded.
function onHighway(
  x: number,
  z: number,
  hub: Point,
  ends: Point[],
  width: number,
) {
  return ends.some((end) => {
    const dx = end.x - hub.x,
      dz = end.z - hub.z;
    const t = clamp(
      ((x - hub.x) * dx + (z - hub.z) * dz) / (dx * dx + dz * dz),
      0,
      1,
    );
    const bend = Math.sin(t * Math.PI) * 10;
    return (
      Math.max(
        Math.abs(x - hub.x - t * dx - bend),
        Math.abs(z - hub.z - t * dz + bend * 0.42),
      ) < width
    );
  });
}
const hubAt = (i:number,j:number) => sectorHub(regionSeed,i,j);

// This evicts only deterministic scenery. Player changes (doors, terrain,
// loot and encounters) are stored outside the sector cache and survive it.
let brushRegions:Point[]=[];
export function pinBrushRegions(points:readonly Point[]){brushRegions=points.slice(0,2);}
export function pruneRegion(player:Point, atlas?:Point) {
  const close=(a:number,b:number,p:Point,r:number)=>
    Math.abs(a-Math.round(p.x/span))<=r&&Math.abs(b-Math.round(p.z/span))<=r;
  const removedRoads=new Set<Point>(), removedSites=new Set<Site>(), cells=new Set<string>(), removedSectors=new Set<LoadedSector>(), gradeCells=new Set<string>();
  for(const [id,s] of sectors) {
    if(close(s.a,s.b,player,2) || (atlas&&close(s.a,s.b,atlas,3)) || brushRegions.some(p=>close(s.a,s.b,p,1))) continue;
    sectors.delete(id);
    removedSectors.add(s);
    for(const k of s.grade)gradeCells.add(k);
    powerDistricts.delete(id);
    villages.delete(id);
    urbanDistricts.delete(id);urbanStreetIndex.delete(id);
    for(const p of s.roads)removedRoads.add(p);
    for(const p of s.sites){removedSites.add(p);indexedSites.remove(p);}
    for(const k of s.cells)cells.add(k);
  }
  for(const k of gradeCells){
    const keep=(gradeRoads.get(k)??[]).filter(s=>!s.owner||!removedSectors.has(s.owner));
    if(keep.length)gradeRoads.set(k,keep);else gradeRoads.delete(k);
  }
  if(!cells.size)return;
  for(const k of cells){
    const keep=(paths.get(k)??[]).filter(p=>!removedRoads.has(p));
    if(keep.length)paths.set(k,keep);else paths.delete(k);
  }
  function compact<T>(source:T[],removed:Set<T>) {
    let n=0;
    for(const entry of source)if(!removed.has(entry))source[n++]=entry;
    source.length=n;
  }
  compact(roads,removedRoads);
  compact(sites,removedSites);
}
export const loadedSectors = () => sectors.size;
// Every sector owns its east and south connections, including both endpoints.
// Their reach plus the 32m terrain margin is smaller than the neighbour ring.
export function expandAround(p: Point) {
  const i = Math.round(p.x / span),
    j = Math.round(p.z / span);
  for (let a = i - 1; a <= i + 1; a++)
    for (let b = j - 1; b <= j + 1; b++) {
      const id = a + "," + b;
      if (sectors.has(id)) continue;
      const owner:LoadedSector={a,b,roads:[],sites:[],cells:new Set(),grade:new Set()};
      sectors.set(id,owner);
      const rng = seedrandom(regionSeed + "/town/" + id),
        hub = hubAt(a, b);
      const ends = [
        hubAt(a + 1, b),
        hubAt(a, b + 1),
        hubAt(a - 1, b),
        hubAt(a, b - 1),
      ];
      path(hub, ends[0],owner);
      path(hub, ends[1],owner);
      const local: Site[] = [],
        junctions = [hub];
      const access = new Map<Point,Point[]>([[hub,[]]]);
      const city = (!a && !b) || rng() < 0.49;
      const count = city
        ? 85 + Math.floor(rng() * 36)
        : 15 + Math.floor(rng() * 13);
      const district = districts[Math.floor(rng() * 12)];
      for (let n = 0; n < 3500 && local.length < count; n++) {
        const k = local.length,
          angle = rng() * Math.PI * 2,
          r = Math.sqrt(rng()) * (city ? 324 : 178);
        const x = hub.x + Math.round(Math.cos(angle) * r) + 0.5,
          z = hub.z + Math.round(Math.sin(angle) * r) + 0.5;
        const kind =
          k < 14
            ? k
            : city && rng() < 0.82
              ? 14 + Math.floor(rng() * 3)
              : Math.floor(rng() * 13);
        const radius =
          kind >= 14
            ? 8 + 2 * Math.floor(rng() * 3)
            : kind === 4
              ? 6
              : [0, 8, 13].includes(kind)
                ? 10
                : 6 + 2 * Math.floor(rng() * 2);
        if (
          Math.hypot(x, z) < 55 ||
          shore(x, z) < radius + 7 ||
          onHighway(x, z, hub, ends, kind === 0 ? 28 : radius + 9) ||
          local.some(
            (s) => dist(s, { x, z }) < (kind === 0 || !s.kind ? 52 : 39),
          )
        )
          continue;
        if (
          [-1, 0, 1].some((u) =>
            [-1, 0, 1].some((v) => shore(x + u * radius, z + v * radius) < 1),
          )
        )
          continue;
        const floors =
          kind >= 14
            ? 3 + Math.floor(rng() * 7)
            : [2, 11].includes(kind)
              ? 2
              : 1;
        const site:Site = {
          x,
          z,
          kind,
          radius,
          floors,
          name: (kind===9&&((a+b)%2===0)?"Военная база":kinds[kind]) + " · " + district + " " + (k + 1),
          landmark:kind===0?"airfield":kind===1||kind===6?"relay":kind===9&&((a+b)%2===0)?"base":undefined,
        };
        sites.push(site);
        owner.sites.push(site);
        indexedSites.add(site);
        local.push(site);
        const door = { x, z: z + radius + 5 };
        const anchor=junctions.reduce((p,q)=>dist(p,door)<dist(q,door)?p:q);
        path(door,anchor,owner);
        const count=Math.max(1,Math.ceil(dist(door,anchor)/1.7)), steps=1+Math.ceil(count/12);
        site.access=[...Array.from({length:steps},(_,i)=>curve(door,anchor,i/(steps-1),Math.min(10,count*.1))),...(access.get(anchor)??[])];
        access.set(door,site.access.slice(1));
        junctions.push(door);
      }
      const village=planVillage(seedKey(regionSeed),a,b,hub,(p,r)=>{
        if(Math.hypot(p.x,p.z)<180||shore(p.x,p.z)<r+6||
          onHighway(p.x,p.z,hub,ends,r+10)||
          local.some(s=>dist(s,p)<s.radius+r+18))return false;
        return [-r,r].every(dx=>[-r,r].every(dz=>shore(p.x+dx,p.z+dz)>3));
      });
      if(village) {
        villages.set(id,village);
        for(const [i,p] of village.houses.entries()){
          const house:Site={...p,kind:14,radius:5.5,floors:1,name:village.name+" · дом "+(i+1),village:id};
          sites.push(house);owner.sites.push(house);indexedSites.add(house);
        }
      }
      const urban=cityClass(seedKey(regionSeed),a,b);
      if(urban){
        // Plan against local owned streets, not the current streaming order.
        const old=new Map<string,Point[]>();
        for(const p of owner.roads)for(let dx=-16;dx<=16;dx+=16)for(let dz=-16;dz<=16;dz+=16){
          const k=key(p.x+dx,p.z+dz),list=old.get(k);
          if(list)list.push(p);else old.set(k,[p]);
        }
        const existing=local.concat(owner.sites.filter(s=>s.village));
        const layout=planCity(seedKey(regionSeed),a,b,hub,urban,existing,shore,
          (x,z)=>onHighway(x,z,hub,ends,5.5)?0:originalRoadDistance(x,z,old.get(key(x,z))??[]));
        urbanDistricts.set(id,layout);
        urbanStreetIndex.set(id,roadBuckets(layout));
        for(const street of layout.streets) {
          const n=Math.max(1,Math.ceil(dist(street.a,street.b)/3.4));
          for(let i=0;i<n;i++){
            const t=i/n,p={x:street.a.x*(1-t)+street.b.x*t,z:street.a.z*(1-t)+street.b.z*t};
            roads.push(p);owner.roads.push(p);
          }
        }
        for(const [i,p] of layout.lots.entries()){
          const site:Site={...p,urban,kind:p.landmark==="office"?16:14,
            name:(p.landmark==="office"?"Офисный центр":"Жилой дом")+" · "+layout.name+" "+(i+1)};
          sites.push(site);owner.sites.push(site);indexedSites.add(site);
        }
      }
      // Infrastructure must avoid local access routes and sidewalks as well
      // as highways. Index only this sector's roads: placement must remain
      // identical regardless of which neighbours have been streamed.
      const infrastructureRoads=new Map<string,Point[]>();
      for(const p of owner.roads){
        const tag=key(p.x,p.z),list=infrastructureRoads.get(tag);
        if(list)list.push(p);else infrastructureRoads.set(tag,[p]);
      }
      const roadNear=(x:number,z:number,r:number)=>{
        for(let i=Math.floor((x-r)/16);i<=Math.floor((x+r)/16);i++)
          for(let j=Math.floor((z-r)/16);j<=Math.floor((z+r)/16);j++){
            const list=infrastructureRoads.get(i+","+j);if(!list)continue;
            for(const p of list)if(Math.abs(p.x-x)<r&&Math.abs(p.z-z)<r)return true;
          }
        return false;
      };
      const localRoad=(x:number,z:number,r:number)=>roadNear(x,z,r+1.7);
      const protectedPlaces=[...owner.sites,...(village?[{...village.camp,radius:7}]:[]),
        ...(urbanDistricts.get(id)?.parks??[])];
      const infra=planInfrastructure(seedKey(regionSeed),a,b,hub,ends,protectedPlaces,shore,
        (x,z,width)=>onHighway(x,z,hub,ends,width),localRoad);
      powerDistricts.set(id,{poles:infra.poles,spans:infra.spans,cables:bucketCables(infra.spans)});
      for(const p of infra.places){
        const def=infrastructureTypes[p.infrastructure];
        const site:Site={...p,kind:def.kind,name:def.label,floors:1};
        sites.push(site);owner.sites.push(site);indexedSites.add(site);
      }
      const complex=placeCompound(seedKey(regionSeed),a,b,hub,(p,r)=>{
        if(owner.sites.some(s=>Math.max(Math.abs(s.x-p.x),Math.abs(s.z-p.z))<r+s.radius+14)||
          onHighway(p.x,p.z,hub,ends,r*1.45+13)||mountainAt(p.x,p.z))return false;
        for(const u of [-1,-.5,0,.5,1])for(const v of [-1,-.5,0,.5,1]){
          const x=p.x+u*r,z=p.z+v*r;
          if(shore(x,z)<5||roadNear(x,z,5))return false;
        }
        // Keep access paths intact even if a lane crosses between the samples.
        return !roadNear(p.x,p.z,r+6);
      });
      if(complex){
        const site:Site={...complex,kind:complex.compound==="shelter"?3:17,
          name:compoundNames[complex.compound],floors:1};
        sites.push(site);owner.sites.push(site);indexedSites.add(site);
      }
    }
}
