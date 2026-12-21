import { writeFileSync } from "node:fs";
import { expect, test } from "vitest";
import { route, endings } from "../src/config/route";
import { sequence } from "../src/config/film";
import { audibleLure } from "../src/config/lure";
import {
  blendFog, buildingCellSize, civilianLook, civilianLooks,
  fogProfile, grassCount, grassProfile, modelLightness, readingDuration, readingProfile,
} from "../src/config/polish";
import { atBuilding, expandAround, generate, sites } from "../src/engine/region";
import { makeSiteIndex } from "../src/engine/siteIndex";

const by = (min: number, inc: number, n: number) =>
  Array.from({ length: n }, (_, i) => +((min + i * inc).toFixed(3)));
const average = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
const sq = (n: number) => n * n;
type Result = { domain: string; variant: object; score: number; detail: object };

test("120 distinct candidates: generate, measure, select, and pin five production profiles", () => {
  const rows: Result[] = [];
  const add = (domain: string, variant: object, score: number, detail: object) =>
    rows.push({ domain, variant, score: +score.toFixed(7), detail });

  const linear = (p: { x: number; z: number }, margin = 0) =>
    sites.find((s) => Math.max(Math.abs(s.x - p.x), Math.abs(s.z - p.z)) <= s.radius + margin);
  const routes: { sites: typeof sites; points: { x: number; z: number }[]; expected: string[] }[] = [];
  for (const seed of ["dawn", "winter", "север", "port", "1986", "valley"]) {
    generate(seed);
    expandAround({ x: 14847, z: -3584 });
    expect(route.every(({x,z}) => Number.isFinite(x) && Number.isFinite(z))).toBe(true);
    const points = [
      ...route.map(({ x, z }) => ({ x, z })),
      ...sites.filter((_, n) => n % 23 === 0).flatMap(({ x, z, radius }) => [
        { x, z }, { x: x + radius, z: z - radius }, { x: x - radius - 0.01, z },
      ]),
      ...Array.from({ length: 201 }, (_, n) => ({x: Math.sin(n * 21) * 1450, z: Math.cos(n * 5) * 1450})),
    ];
    const expected = points.map((p) => linear(p)?.name ?? "");
    // Current game index must match object identity, not just a result count.
    for (const p of points) {
      expect(atBuilding(p)).toBe(linear(p));
      expect(atBuilding(p, -0.5)).toBe(linear(p, -0.5));
    }
    routes.push({ sites: [...sites], points, expected });
  }
  for (const size of by(12, 4, 24)) {
    let checks = 0, cells = 0, queries = 0, mismatches = 0;
    for (const route of routes) {
      const index = makeSiteIndex<typeof sites[number]>(size);
      for (const site of route.sites) index.add(site);
      cells += index.cells;
      route.points.forEach((p, i) => {
        if ((index.find(p)?.name ?? "") !== route.expected[i]) mismatches++;
        checks += index.candidates(p).length;
        queries++;
      });
    }
    add("world-index", { size }, checks / queries + cells / queries * 0.55 + mismatches * 1000,
      { checks, cells, queries, mismatches });
  }

  for (const density of by(2.6, 0.3, 4))
    for (const patchWeight of [2.4, 3, 3.6])
      for (const lowScale of [0.36, 0.42]) {
        const profile = { density, patchWeight, lowScale };
        const points = Array.from({ length: 120 }, (_, i) => ({
          patch: Math.sin(i * 19) * 0.92, noise: (Math.cos(i * 11) + 1) / 2, wet: i % 4 === 0,
        }));
        const high = average(points.map((p) => grassCount(p.patch, p.noise, p.wet, false, profile)));
        const low = average(points.map((p) => grassCount(p.patch, p.noise, p.wet, true, profile)));
        const contrast = grassCount(0.85, .5, true, false, profile) - grassCount(-.85, .5, false, false, profile);
        add("foliage", profile, sq(high - 4.65) + sq(low - 1.55) + sq(contrast - 6) * .065,
          { high, low, contrast });
      }

  const unique = civilianLooks.slice(0, 12);
  for (const brightness of by(.79, .025, 24)) {
    const looks = unique.map((_, i) => civilianLook(i, brightness));
    const luma = (n: number) => .2126 * ((n >> 16) & 255) + .7152 * ((n >> 8) & 255) + .0722 * (n & 255);
    const mean = average(looks.map((c) => luma(c.coat)));
    // Night background is dark; prefer outlines over light, clipped flat fills.
    const dark = looks.filter((c) => luma(c.coat) * .58 < 45).length;
    const clipped = looks.filter((c) => [0,8,16].some((shift) => ((c.coat >> shift) & 255) >= 239)).length;
    add("characters", { brightness }, sq((mean - 109) / 14) + dark * .3 + clipped * .2,
      { mean, dark, clipped, distinct: new Set(looks.map((c) => c.coat)).size });
  }

  const subtitles = [0, 4, 8, 11].flatMap((chapter) => [true, false].flatMap((yes) =>
    sequence(chapter, Array<boolean>(14).fill(yes), "").map((shot) => shot[2])
  )).concat(Object.keys(endings).flatMap((end) => sequence(14, [], end).map((shot) => shot[2])));
  for (const lead of by(2.35, 0.25, 4))
    for (const charsPerSecond of by(12.5, 0.65, 6)) {
      const profile = { lead, charsPerSecond };
      const times = subtitles.map((line) => readingDuration(line, profile));
      const target = subtitles.map((line) => Math.min(13, Math.max(6, 2.4 +
        line.length / 14.5 + (line.match(/[.…!?]/g)?.length ?? 0) * .12)));
      add("subtitles", profile, average(times.map((t, i) => sq(t - target[i]))),
        { min: Math.min(...times), max: Math.max(...times), sample: times.length });
    }

  for (const rise of by(3.75, .85, 6))
    for (const clear of by(7, 1.1, 4)) {
      const profile = { rise, clear };
      const arriving = blendFog(.008, .035, 8, profile);
      const leaving = blendFog(.035, .008, 10, profile);
      const step = blendFog(.008, .035, 1/30, profile) - .008;
      add("weather-fog", profile, sq((arriving - .028) * 1000) +
        sq((leaving - .018) * 1000) + Math.max(0, step - .00025) * 1000,
        { arriving, leaving, step });
    }

  expect(rows).toHaveLength(120);
  expect(new Set(rows.map((r) => r.domain + JSON.stringify(r.variant))).size).toBe(120);
  expect(rows.filter((r) => r.domain === "world-index").every((r) =>
    (r.detail as {mismatches: number}).mismatches === 0)).toBe(true);
  const names = [...new Set(rows.map((r) => r.domain))];
  const winners = names.map((name) => rows.filter((r) => r.domain === name).sort((a,b) => a.score-b.score)[0]);
  if (process.env.DAWN_POLISH_REPORT)
    writeFileSync(process.env.DAWN_POLISH_REPORT, JSON.stringify({
      disclaimer: "Heuristic candidate measurements. Not player surveys, FPS results or 120 shipped features.",
      iterations: rows.length, winners, trials: rows,
    }, null, 2) + "\n");
  if (process.env.DAWN_POLISH_DRAFT !== "1") {
    expect(winners.map((w) => w.variant)).toEqual([
      { size: buildingCellSize }, grassProfile, { brightness: modelLightness }, readingProfile, fogProfile,
    ]);
  }
}, 30000);

test("lures expire and rain-limited hearing cannot select a distant lure", () => {
  const lure = { x: 14, z: 8, until: 12 };
  expect(audibleLure({x:0,z:0}, lure, 4, 1)).toBe(lure);
  expect(audibleLure({x:0,z:0}, lure, 4, .45)).toBeUndefined();
  expect(audibleLure({x:0,z:0}, lure, 12, 1)).toBeUndefined();
});
