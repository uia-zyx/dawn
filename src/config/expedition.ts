import seedrandom from "seedrandom";
import type { Point } from "../engine/types";
import {dryRoadPercentPerMeter} from "./fuelTransfer";
import { chapters, story } from "./expeditionStory";

export const sectorSize = 1024;
export const legSectors = 14;
export const expeditionLength = story.reduce(
  (n, entries) => n + entries.length,
  0,
);
export const chapterSize = story[0].length;
export const edition = 1;
/** @deprecated Same dry-road estimate in all modes; drivingFuelLiters is authoritative. */
export const expeditionFuelPerMeter = dryRoadPercentPerMeter("sedan");
export const initialJourney = () => ({
  version: edition as 1,
  choices: [] as boolean[],
  stage: 0,
  walked: 0,
  driven: 0,
});
export type Journey = ReturnType<typeof initialJourney>;
export const lengthBetween = (a: Point, b: Point) =>
  Math.hypot(a.x - b.x, a.z - b.z);
export const formatDistance = (n: number) =>
  n < 1000
    ? Math.ceil(n) + " м"
    : (n / 1000).toFixed(n >= 10000 ? 0 : 1).replace(".", ",") + " км";
export function hubAt(seed: string, a: number, b: number): Point {
  const r = seedrandom(seed + "/hub/" + a + "/" + b);
  return {
    x: a * sectorSize + Math.round(r() * 240 - 120),
    z: b * sectorSize + Math.round(r() * 240 - 120),
  };
}
export function curve(a: Point, b: Point, t: number, bendMax = 10): Point {
  const bend = Math.sin(t * Math.PI) * bendMax;
  return {
    x: a.x + (b.x - a.x) * t + bend,
    z: a.z + (b.z - a.z) * t - bend * 0.42,
  };
}
export function missionLeg(a: Point, b: Point) {
  const reverse = a.x + a.z > b.x + b.z;
  return (t: number) => (reverse ? curve(b, a, 1 - t) : curve(a, b, t));
}

const shifts = [
  [1, 0],
  [1, 0],
  [1, 0],
  [0, -1],
  [1, 0],
  [0, -1],
  [1, 0],
  [1, 0],
  [1, 0],
  [0, -1],
  [1, 0],
  [1, 0],
  [0, 1],
  [1, 0],
  [1, 0],
  [0, 1],
] as const;
export type Mission = Point & {
  index: number;
  chapter: number;
  title: string;
  place: string;
  task: "signal" | "search" | "cross";
  scene: string;
  yes: string;
  no: string;
  resultA: string;
  resultB: string;
  trail: Point[];
  stops: Point[];
  distance: number;
  lowerBound: number;
  cumulative: number;
};
export function planExpedition(seed: string, start: Point, access:Point[]=[]): Mission[] {
  const hub=access.at(-1)??start;
  let a = Math.round(hub.x / sectorSize),
    b = Math.round(hub.z / sectorSize);
  let prev = start,
    cumulative = 0;
  let index = 0;
  return story.flatMap((entries, chapter) =>
    entries.map((entry) => {
      const [title, place, task, scene, yes, no, resultA, resultB] = entry;
      const [da, db] = shifts[index % shifts.length];
      const trail = index===0 && access.length ? [prev,...access] : [prev];
      const first=hubAt(seed,a,b);
      if(lengthBetween(trail.at(-1)!,first)>.001)trail.push(first);
      let lastRoad = missionLeg(first,first);
      for (let j = 0; j < legSectors; j++) {
        const origin = hubAt(seed, a, b);
        a += da;
        b += db;
        const end = hubAt(seed, a, b);
        lastRoad = missionLeg(origin, end);
        for (let k = 1; k <= 12; k++) trail.push(lastRoad(k / 12));
      }
      const finish = trail.at(-1)!;
      const stops =
        task === "signal"
          ? [finish]
          : task === "search"
            ? [lastRoad(0.91), finish]
            : [lastRoad(0.84), lastRoad(0.954), finish];
      const distance = trail
        .slice(1)
        .reduce((sum, p, i) => sum + lengthBetween(trail[i], p), 0);
      cumulative += distance;
      const lowerBound = lengthBetween(prev, finish);
      prev = finish;
      return {
        ...finish,
        index: index++,
        chapter,
        title,
        place,
        task,
        scene,
        yes,
        no,
        resultA,
        resultB,
        trail,
        stops,
        distance,
        lowerBound,
        cumulative,
      };
    }),
  );
}

export function remainingRoute(missions: Mission[], cleared: number) {
  return missions.slice(cleared).reduce((sum, m) => sum + m.distance, 0);
}
export function nextRoadPoint(trail: Point[], p: Point, look = 270): Point {
  let best = Infinity,
    closest = 0,
    frac = 0;
  for (let i = 1; i < trail.length; i++) {
    const a = trail[i - 1],
      b = trail[i],
      x = b.x - a.x,
      z = b.z - a.z;
    const t = Math.max(
      0,
      Math.min(1, ((p.x - a.x) * x + (p.z - a.z) * z) / (x * x + z * z || 1)),
    );
    const d = Math.hypot(a.x + x * t - p.x, a.z + z * t - p.z);
    if (d < best) {
      best = d;
      closest = i;
      frac = t;
    }
  }
  if (best > 90) {
    const a = trail[Math.max(0, closest - 1)],
      b = trail[closest];
    return { x: a.x + (b.x - a.x) * frac, z: a.z + (b.z - a.z) * frac };
  }
  for (let i = Math.max(1, closest); i < trail.length; i++) {
    const a = trail[i - 1],
      b = trail[i],
      d = lengthBetween(a, b);
    const from = i === closest ? frac : 0;
    const remaining = d * (1 - from);
    if (d > 0 && look <= remaining) {
      const f = from + look / d;
      return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f };
    }
    look -= remaining;
  }
  return trail.at(-1)!;
}

export function optionsForEnding(
  original: boolean[],
  journey: Journey,
  tapes: number,
) {
  const options = ["Тишина"];
  if (tapes >= 3) options.push("Бумажные звёзды");
  // A chapter can disagree with the others. Community endings need a
  // separate mandate from both the early allies and regional posts.
  const mandates = chapters.map(
    (_, i) =>
      journey.choices
        .slice(i * chapterSize, (i + 1) * chapterSize)
        .filter(Boolean).length,
  );
  const oldSupport = original.filter(Boolean).length;
  if (
    original[8] &&
    original[11] &&
    oldSupport >= 7 &&
    mandates.every((n) => n >= 8)
  )
    options.push("Новый рассвет");
  if (original[9] && oldSupport >= 4 && mandates[0] + mandates[2] >= 12)
    options.push("Последний поезд");
  if (!original[10] || mandates[1] < 8) options.push("Наследие");
  if (oldSupport < 4 && mandates.reduce((sum, n) => sum + n, 0) < 26)
    options.push("Один среди мёртвых");
  return options;
}
