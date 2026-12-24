import { potholeDepth } from "../config/suspension";
import { groundTriangle } from "./groundProfile";
import { streetPatches, intersect, type Rect } from "./streetSurfaces";
import {
  clipRoadPolygon,
  potholeBounds,
  potholeSeverity,
  withoutRoadRect,
} from "./roadDecay";
import type { Point } from "./types";
import type { CityPlan } from "./urbanPlan";

const resolution = 4,
  side = resolution + 1;
type Cells = Map<string, Float32Array>;
const chunks = new Map<string, Cells>();
const key = (x: number, z: number) => x + "," + z;
const chunkKey = (x: number, z: number) =>
  key(Math.floor(x / 32), Math.floor(z / 32));
export const clearRoadCuts = () => chunks.clear();
export const dropRoadCuts = (id: string) => chunks.delete(id);
export function roadCutAt(x: number, z: number) {
  if(!chunks.size)return 0;
  let bx = Math.floor(x),
    bz = Math.floor(z);
  const get = (x: number, z: number) =>
    chunks.get(chunkKey(x, z))?.get(key(x, z));
  let c = get(bx, bz);
  // A chunk may be meshed before its neighbor. Share the exact border
  // value from the already-built side instead of exhibiting a zero-height lip.
  if (!c && x === bx) {
    c = get(bx - 1, bz);
    if (c) bx--;
  }
  if (!c && z === bz) {
    c = get(bx, bz - 1);
    if (c) bz--;
  }
  if (!c && x === bx && z === bz) {
    c = get(bx - 1, bz - 1);
    if (c) {
      bx--;
      bz--;
    }
  }
  if (!c) return 0;
  const u = (x - bx) * resolution,
    v = (z - bz) * resolution,
    i = Math.min(resolution - 1, Math.floor(u)),
    j = Math.min(resolution - 1, Math.floor(v)),
    k = i * side + j;
  return groundTriangle(
    c[k],
    c[k + side],
    c[k + 1],
    c[k + side + 1],
    u - i,
    v - j,
  );
}
const covers = (r: Rect, x: number, z: number) =>
  x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;
export function buildRoadCuts(
  id: string,
  seed: number,
  district: CityPlan | undefined,
  bounds: Rect,
  shore: (x: number, z: number) => number,
  excluded: (x: number, z: number) => boolean,
) {
  const cells: Cells = new Map();
  if (!district) {
    chunks.delete(id);
    return cells;
  }
  const affected = potholeBounds(seed, district, bounds, shore);
  if (!affected.length) {
    chunks.delete(id);
    return cells;
  }
  // Use a halo so a vertex exactly on a chunk seam has the same bridge/
  // asphalt test in both chunks. Original bridge decks are never changed.
  const halo = {
    x0: bounds.x0 - 1,
    z0: bounds.z0 - 1,
    x1: bounds.x1 + 1,
    z1: bounds.z1 + 1,
  };
  const roads = streetPatches(district.streets, halo, shore);
  const asphalt = roads.filter((r) => r.kind === "asphalt"),
    decks = roads.filter((r) => r.kind === "deck");
  const points = new Map<string, number>(),
    tried = new Set<string>();
  const sample = (x: number, z: number) => {
    const at = key(x, z),
      seen = points.get(at);
    if (seen !== undefined) return seen;
    const depth =
      !excluded(x, z) &&
      asphalt.some((r) => covers(r, x, z)) &&
      !decks.some((r) => covers(r, x, z))
        ? potholeDepth(potholeSeverity(seed, district, x, z, shore))
        : 0;
    points.set(at, depth);
    return depth;
  };
  for (const area of affected) {
    const r = intersect(area, bounds);
    if (!r) continue;
    for (let x = Math.floor(r.x0); x < r.x1; x++)
      for (let z = Math.floor(r.z0); z < r.z1; z++) {
        const tag = key(x, z);
        if (tried.has(tag)) continue;
        tried.add(tag);
        const grid = new Float32Array(side * side);
        for (let i = 0; i < side; i++)
          for (let j = 0; j < side; j++)
            grid[i * side + j] = sample(x + i / resolution, z + j / resolution);
        if (grid.some((n) => n > 0)) cells.set(tag, grid);
      }
  }
  if (cells.size) chunks.set(id, cells);
  else chunks.delete(id);
  return cells;
}
export const cutCell = (cells: Cells, x: number, z: number) =>
  cells.has(key(x, z));
// Geometry and physics use the same NW/NE/SW diagonal on a quarter-metre grid.
export function splitCutCell(
  x: number,
  z: number,
  emit: (tri: Point[]) => void,
) {
  const s = 1 / resolution;
  for (let i = 0; i < resolution; i++)
    for (let j = 0; j < resolution; j++) {
      const a = x + i * s,
        b = z + j * s;
      const nw = { x: a, z: b },
        ne = { x: a + s, z: b },
        sw = { x: a, z: b + s },
        se = { x: a + s, z: b + s };
      emit([nw, ne, sw]);
      emit([sw, ne, se]);
    }
}
function clipDiagonal(
  poly: Point[],
  x: number,
  z: number,
  s: number,
  sign: number,
) {
  const out: Point[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i],
      b = poly[(i + 1) % poly.length];
    const u = (a.x + a.z - x - z - s) * sign,
      v = (b.x + b.z - x - z - s) * sign;
    if (u >= -1e-8) out.push(a);
    if (u * v < -1e-14) {
      const t = u / (u - v);
      out.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
    }
  }
  return out.length >= 3 ? out : [];
}
export function drapeRoad(
  poly: Point[],
  cells: Cells,
  emit: (p: Point[], cut: boolean) => void,
) {
  if (!poly.length) return;
  const b = {
    x0: Math.min(...poly.map((p) => p.x)),
    x1: Math.max(...poly.map((p) => p.x)),
    z0: Math.min(...poly.map((p) => p.z)),
    z1: Math.max(...poly.map((p) => p.z)),
  };
  let intact = [b];
  for (let x = Math.floor(b.x0); x < b.x1; x++)
    for (let z = Math.floor(b.z0); z < b.z1; z++) {
      if (!cutCell(cells, x, z)) continue;
      intact = intact.flatMap((r) =>
        withoutRoadRect(r, { x0: x, z0: z, x1: x + 1, z1: z + 1 }),
      );
      const s = 1 / resolution;
      for (let i = 0; i < resolution; i++)
        for (let j = 0; j < resolution; j++) {
          const a = x + i * s,
            bz = z + j * s;
          const p = clipRoadPolygon(poly, {
            x0: a,
            z0: bz,
            x1: a + s,
            z1: bz + s,
          });
          if (!p.length) continue;
          for (const sign of [-1, 1]) {
            const face = clipDiagonal(p, a, bz, s, sign);
            if (face.length) emit(face, true);
          }
        }
    }
  for (const r of intact) {
    const p = clipRoadPolygon(poly, r);
    if (p.length) emit(p, false);
  }
}

/** Draping a narrow surface decal differs from a level street slab: split
 * even intact cells at the real triangle edge (or the quarter-metre scar
 * lattice). No footprint lies across a different terrain plane. */
export function drapeLegacyRoadDecal(poly:Point[],bounds:Rect,cells:Cells,
    emit:(p:Point[],x:number,z:number)=>void){
  const clipped=clipRoadPolygon(poly,bounds);if(!clipped.length)return;
  const x0=Math.floor(Math.min(...clipped.map(p=>p.x))),x1=Math.ceil(Math.max(...clipped.map(p=>p.x)));
  const z0=Math.floor(Math.min(...clipped.map(p=>p.z))),z1=Math.ceil(Math.max(...clipped.map(p=>p.z)));
  for(let x=x0;x<x1;x++)for(let z=z0;z<z1;z++){
    const n=cutCell(cells,x,z)?resolution:1,s=1/n;
    for(let i=0;i<n;i++)for(let j=0;j<n;j++){
      const a=x+i*s,b=z+j*s;
      const p=clipRoadPolygon(clipped,{x0:a,x1:a+s,z0:b,z1:b+s});if(!p.length)continue;
      for(const sign of [-1,1]){
        const face=clipDiagonal(p,a,b,s,sign);
        if(face.length){
          // Clipping boundaries can touch without forming a real area.
          let area=0;for(let k=1;k+1<face.length;k++)area+=(face[k].x-face[0].x)*(face[k+1].z-face[0].z)-(face[k].z-face[0].z)*(face[k+1].x-face[0].x);
          if(Math.abs(area)>1e-8)emit(face,x,z);
        }
      }
    }
  }
}
