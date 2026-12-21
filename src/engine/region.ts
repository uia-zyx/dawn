import { rutAt } from "./ruts";
import { zones } from "../config/anomalies";
import { createNoise2D } from "simplex-noise";
import seedrandom from "seedrandom";
import { dist, clamp } from "./math";
import type { Point } from "./types";
import { route } from "../config/route";
import { curve, hubAt as sectorHub, planExpedition, type Mission } from "../config/expedition";
import { planVillage, sectorSpan, type Village } from "./villagePlan";
import { seedKey } from "./scenery";
import { buildingCellSize } from "../config/polish";
import { makeSiteIndex } from "./siteIndex";

export type Site = Point & {
  name: string;
  kind: number;
  radius: number;
  floors: number;
  village?: string;
  access?: Point[];
};
export const sites: Site[] = [];
export const villages = new Map<string,Village>();
export function villageAround(p:Point) {
  const x=Math.round(p.x/sectorSpan),z=Math.round(p.z/sectorSpan);
  return villages.get(x+","+z);
}
const indexedSites = makeSiteIndex<Site>(buildingCellSize);
export const atBuilding = (p: Point, margin = 0) =>
  margin <= 0 ? indexedSites.find(p, margin) : sites.find(
    (s) =>
      Math.max(Math.abs(p.x - s.x), Math.abs(p.z - s.z)) <= s.radius + margin,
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
type LoadedSector = { a:number; b:number; roads:Point[]; sites:Site[]; cells:Set<string> };
const sectors = new Map<string,LoadedSector>();
export let expedition: Mission[] = [];

const key = (x: number, z: number) =>
  Math.floor(x / 16) + "," + Math.floor(z / 16);
let noise = createNoise2D(seedrandom("dawn"));
function path(a: Point, b: Point, owner?: LoadedSector) {
  const n = Math.max(1, Math.ceil(dist(a, b) / 1.7));
  for (let i = 0; i <= n; i++) {
    const p = curve(a,b,i/n,Math.min(10,n*.1));
    roads.push(p);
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
  sectors.clear();
  villages.clear();
  const rng = seedrandom(seed);
  noise = createNoise2D(rng);
  sites.length = roads.length = 0;
  indexedSites.clear();
  paths.clear();
  expandAround({ x: 0, z: 0 });
  const starts = sites.filter(
    (s) =>
      s.kind === 4 &&
      !zones.some((q) => dist(q, s) < 42) &&
      shore(s.x - 15, s.z + 7) > 16 &&
      shore(s.x - 15.5, s.z + 16.5) > 4 &&
      shore(s.x - 12.5, s.z + 17.5) > 3 &&
      !sites.some((q) => q !== s && dist(q, { x: s.x - 15, z: s.z + 10 }) < 22),
  );
  const start =
    starts[Math.floor(rng() * starts.length)] ??
    sites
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
    const available = sites.filter(
      (s) => s.kind === kind && !used.has(s) && dist(zones[1], s) > 15,
    );
    const prior = route[i + 1];
    available.sort((a, b) => dist(prior, a) - dist(prior, b));
    const site =
      available[
        Math.floor(rng() * Math.min(i < 3 ? 1 : 3, available.length))
      ] ?? sites.find((s) => !used.has(s) && s !== sites[0])!;
    used.add(site);
    route[i + 2].x = site.x;
    route[i + 2].z = site.z;
  });
  const departure=sites.find(s=>s.x===route[12].x&&s.z===route[12].z);
  expedition=planExpedition(seed,route[12],departure?.access);
  const snowy=expedition.filter(row=>row.chapter===1);
  snowWest=snowy[0].x-18000;
  snowEast=snowy.at(-1)!.x-11000;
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
  return Math.min(main, tributary, stream, Math.hypot(x, z) < 55 ? 100 : lake);
}
export function roadDistance(x: number, z: number) {
  let best = 256;
  for (const p of paths.get(key(x, z)) ?? [])
    best = Math.min(best, (x - p.x) ** 2 + (z - p.z) ** 2);
  return Math.sqrt(best);
}
let snowWest=Infinity,snowEast=-Infinity;
function winterBelt(x:number,z:number){
  const shift=Math.sin(z/16000)*7600;
  return clamp(Math.min(x-snowWest+shift,snowEast-x-shift)/12000,0,1);
}
export function terrain(x: number, z: number) {
  const edge = shore(x, z),
    road = roadDistance(x, z);
  const cold=winterBelt(x,z);
  const wet = noise(x / 89 + 4, z / 89) > 0.27+cold*.38 && edge < 19;
  const ridge = Math.max(0, noise(x / 145, z / 145) - 0.13);
  const peak = ridge * ridge * (37+cold*20) + Math.max(0, noise(x / 52, z / 52)) * 3
    + cold*(3+Math.max(0,noise(x/360,z/360))*4);
  const h =
    peak *
    clamp((edge - 2) / 18, 0, 1) *
    clamp((road - 4) / 18, 0, 1) *
    clamp((Math.hypot(x, z) - 36) / 30, 0, 1);
  return {
    edge,
    road,
    wet,
    h,
    cold,
    patch: noise(x / 6, z / 6) * 0.64 + noise(x / 19 + 38, z / 19) * 0.36,
    forest:
      noise(x / 65 + 21, z / 65) * 0.75 + noise(x / 15 + 19, z / 15) * 0.25,
  };
}
export const cell = (x: number, z: number) =>
  Math.floor(x) + "," + Math.floor(z);
export const heights = new Map<string, number>();
export function elevation(x: number, z: number) {
  const a = Math.floor(x - 0.5),
    b = Math.floor(z - 0.5),
    u = x - a - 0.5,
    v = z - b - 0.5;
  const h = (i: number, j: number) => heights.get(i + "," + j) ?? 0;
  return (
    (1 - v) * ((1 - u) * h(a, b) + u * h(a + 1, b)) +
    v * ((1 - u) * h(a, b + 1) + u * h(a + 1, b + 1)) -
    (excavated.get(cell(x, z)) ?? 0) - rutAt(x,z)
  );
}
export function blocked(x: number, z: number) {
  if (elevation(x, z) > 9) return true;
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
export function pruneRegion(player:Point, atlas?:Point) {
  const close=(a:number,b:number,p:Point,r:number)=>
    Math.abs(a-Math.round(p.x/span))<=r&&Math.abs(b-Math.round(p.z/span))<=r;
  const removedRoads=new Set<Point>(), removedSites=new Set<Site>(), cells=new Set<string>();
  for(const [id,s] of sectors) {
    if(close(s.a,s.b,player,2) || (atlas&&close(s.a,s.b,atlas,3))) continue;
    sectors.delete(id);
    villages.delete(id);
    for(const p of s.roads)removedRoads.add(p);
    for(const p of s.sites){removedSites.add(p);indexedSites.remove(p);}
    for(const k of s.cells)cells.add(k);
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
      const owner:LoadedSector={a,b,roads:[],sites:[],cells:new Set()};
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
          name: kinds[kind] + " · " + district + " " + (k + 1),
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
    }
}
