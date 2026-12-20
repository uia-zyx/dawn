import { createNoise2D } from "simplex-noise";
import seedrandom from "seedrandom";
import { dist, clamp } from "./math";
import type { Point } from "./types";
import { route } from "../config/route";

export const sites: (Point & { name: string; kind: number })[] = [];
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
];
const paths = new Map<string, Point[]>();
const key = (x: number, z: number) =>
  Math.floor(x / 16) + "," + Math.floor(z / 16);
let noise = createNoise2D(seedrandom("dawn"));
function path(a: Point, b: Point) {
  const n = Math.ceil(dist(a, b));
  for (let i = 0; i <= n; i++) {
    const t = i / n,
      bend = Math.sin(t * Math.PI) * Math.min(10, n * 0.1);
    const p = {
      x: a.x + (b.x - a.x) * t + bend,
      z: a.z + (b.z - a.z) * t - bend * 0.42,
    };
    roads.push(p);
    for (let dx = -16; dx <= 16; dx += 16)
      for (let dz = -16; dz <= 16; dz += 16) {
        const k = key(p.x + dx, p.z + dz);
        if (!paths.has(k)) paths.set(k, []);
        paths.get(k)!.push(p);
      }
  }
}
export function generate(seed: string) {
  regionSeed = seed;
  visited.clear();
  const rng = seedrandom(seed);
  noise = createNoise2D(rng);
  sites.length = roads.length = 0;
  paths.clear();
  const hubs: Point[] = [{ x: 4, z: 4 }];
  path({ x: 4, z: -21 }, { x: 4, z: 22 });
  for (let i = 0; i < 12; i++) {
    let hub: Point;
    do {
      hub = {
        x: Math.round(rng() * 880 - 440),
        z: Math.round(rng() * 880 - 440),
      };
    } while (hubs.some((p) => dist(p, hub) < 140));
    const nearest = hubs.reduce((a, b) =>
      dist(hub, a) < dist(hub, b) ? a : b,
    );
    path(hub, nearest);
    hubs.push(hub);
    for (let j = 0; j < 12; j++) {
      const kind = (j + i) % 12;
      for (let tries = 0; tries < 500; tries++) {
        const a = rng() * Math.PI * 2,
          r = 14 + rng() * (tries > 150 ? 84 : 57);
        const p = {
          x: Math.round(hub.x + Math.cos(a) * r) + 0.5,
          z: Math.round(hub.z + Math.sin(a) * r) + 0.5,
        };
        if (
          Math.hypot(p.x, p.z) < 55 ||
          sites.some(
            (s) => dist(s, p) < (kind === 0 || s.kind === 0 ? 36 : 20),
          ) ||
          shore(p.x, p.z) < 12
        )
          continue;
        sites.push({ ...p, kind, name: kinds[kind] + " · " + districts[i] });
        path(hub, { x: p.x, z: p.z + 9 });
        break;
      }
    }
  }
  sites.unshift({ x: 19.5, z: -12.5, name: "Мастерская Семёныча", kind: 4 });
  path({ x: 4, z: -3 }, { x: 19, z: -3 });
  const starts = sites.filter(
    (s) =>
      s.kind === 4 &&
      s !== sites[0] &&
      shore(s.x - 15, s.z + 7) > 16 &&
      !sites.some((q) => q !== s && dist(q, { x: s.x - 15, z: s.z + 10 }) < 22),
  );
  const start = starts[Math.floor(rng() * starts.length)] ?? sites[0];
  route[0].x = start.x - 15.5;
  route[0].z = start.z + 5.5;
  route[1].x = start.x;
  route[1].z = start.z;
  const stop = route[0];
  path({ x: stop.x, z: stop.z - 12 }, { x: stop.x, z: stop.z + 24 });
  path(stop, { x: start.x, z: start.z + 9 });
  const used = new Set<Point>([start]);
  [2, 1, 6, 9, 5, 10, 3, 8, 0, 2, 11, 1].forEach((kind, i) => {
    const available = sites.filter((s) => s.kind === kind && !used.has(s));
    const prior = route[i + 1];
    available.sort((a, b) => dist(prior, a) - dist(prior, b));
    const site =
      available[Math.floor(rng() * available.length)] ??
      sites.find((s) => !used.has(s) && s !== sites[0])!;
    used.add(site);
    route[i + 2].x = site.x;
    route[i + 2].z = site.z;
  });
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
  const fork=((z+noise(x/153,92)*31)%510+510)%510;
  const stream = Math.abs(fork - 255) - 5;
  return Math.min(main, tributary, stream, Math.hypot(x, z) < 55 ? 100 : lake);
}
export function roadDistance(x: number, z: number) {
  let best = 256;
  for (const p of paths.get(key(x, z)) ?? [])
    best = Math.min(best, (x - p.x) ** 2 + (z - p.z) ** 2);
  return Math.sqrt(best);
}
export function terrain(x: number, z: number) {
  const edge = shore(x, z),
    road = roadDistance(x, z);
  const wet = noise(x / 89 + 4, z / 89) > 0.27 && edge < 19;
  const ridge = Math.max(0, noise(x / 145, z / 145) - 0.13);
  const peak = ridge * ridge * 37 + Math.max(0, noise(x / 52, z / 52)) * 3;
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
    patch: noise(x / 6, z / 6) * 0.64 + noise(x / 19 + 38, z / 19) * 0.36,
    forest:
      noise(x / 65 + 21, z / 65) * 0.75 + noise(x / 15 + 19, z / 15) * 0.25,
  };
}
export const cell = (x: number, z: number) =>
  Math.floor(x) + "," + Math.floor(z);
export const heights = new Map<string, number>();
export function elevation(x: number, z: number) {
  const k = cell(x, z);
  return (heights.get(k) ?? 0) - (excavated.get(k) ?? 0);
}
export function blocked(x: number, z: number) {
  if (elevation(x, z) > 9) return true;
  return (
    shore(x, z) < -1 && (roadDistance(x, z) > 3.6 || excavated.has(cell(x, z)))
  );
}

// Districts use independent streams so arriving from the other side yields identical settlements.
const visited = new Set<string>();
let regionSeed = "";
function hubAt(i: number, j: number) {
  const r = seedrandom(regionSeed + "/hub/" + i + "/" + j);
  return {
    x: i * 270 + Math.round(r() * 112 - 56),
    z: j * 270 + Math.round(r() * 112 - 56),
  };
}
export function expandAround(p: Point) {
  const i = Math.round(p.x / 270),
    j = Math.round(p.z / 270);
  for (let a = i - 1; a <= i + 1; a++)
    for (let b = j - 1; b <= j + 1; b++) {
      const id = a + "," + b;
      if (Math.max(Math.abs(a), Math.abs(b)) < 3 || visited.has(id)) continue;
      visited.add(id);
      const rng = seedrandom(regionSeed + "/town/" + id),
        hub = hubAt(a, b);
      const local: Point[] = [];
      const count = 7 + Math.floor(rng() * 16);
      for (let n = 0; n < 400 && local.length < count; n++) {
        const x = hub.x + Math.floor(rng() * 140 - 70) + 0.5,
          z = hub.z + Math.floor(rng() * 140 - 70) + 0.5;
        if (shore(x, z) < 13 || local.some((s) => dist(s, { x, z }) < 23))
          continue;
        const kind = Math.floor(rng() * kinds.length);
        const site = {
          x,
          z,
          kind,
          name:
            kinds[kind] + " · " + districts[Math.floor(rng() * 12)] + " " + id,
        };
        local.push(site);
        sites.push(site);
        path(hub, { x, z: z + 9 });
      }
      for (const [u, v] of [
        [a - 1, b],
        [a, b - 1],
        [a + 1, b],
        [a, b + 1],
      ]) {
        if (Math.max(Math.abs(u), Math.abs(v)) < 3) {
          const near = sites
            .filter((s) => Math.max(Math.abs(s.x), Math.abs(s.z)) < 545)
            .reduce((x, y) => (dist(x, hub) < dist(y, hub) ? x : y));
          path(hub, { x: near.x, z: near.z + 9 });
        } else if (u > a || v > b) path(hub, hubAt(u, v));
      }
    }
}
