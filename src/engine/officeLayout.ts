import {
  hubAt,
  missionLeg,
  nextRoadPoint,
  sectorSize,
} from "../config/expedition";
import { officeStops } from "../config/office";
import { townDistrictAt, shore, type Site } from "./region";
import type { Point } from "./types";
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
export type OfficePoint = Point & {
  place: string;
  title: string;
  hint: string;
  line: string;
  action: string;
  interior: boolean;
  path: Point[];
};
export type OfficeDay = {
  stops: OfficePoint[];
  returnPath: Point[];
  meters: number;
  sites: Site[];
};
const interior = (site: Site, dx = 0): Point => ({
  x: site.x + dx,
  z: site.z + site.radius - 2.65,
});
const outside = (site: Site, dx = 0): Point => ({
  x: site.x + dx,
  z: site.z + site.radius + 4,
});
const sector = (p: Point) => ({
  a: Math.round(p.x / sectorSize),
  b: Math.round(p.z / sectorSize),
});
export function officeRoad(
  seed: string,
  start: Site,
  end: Site,
  from: Point,
  to: Point,
) {
  if (start === end) return [from, to];
  const a = sector(start),
    b = sector(end);
  const road: Point[] = [
    from,
    ...(start.access ?? [outside(start)]),
    hubAt(seed, a.a, a.b),
  ];
  const other = [to, ...(end.access ?? [outside(end)]), hubAt(seed, b.a, b.b)];
  if (a.a === b.a && a.b === b.b) {
    // City's access streets share a tree. Change branches at the first
    // common junction, rather than sending both legs back through the hub.
    const key = (p: Point) => p.x + ":" + p.z;
    const dest = new Map(other.map((p, i) => [key(p), i]));
    const i = road.findIndex((p) => dest.has(key(p)));
    if (i >= 0) {
      const j = dest.get(key(road[i]))!;
      return [...road.slice(0, i + 1), ...other.slice(0, j).reverse()].filter(
        (p, i, all) => !i || distance(p, all[i - 1]) > 0.05,
      );
    }
  }
  const walkAxis = (axis: "a" | "b") => {
    while (a[axis] !== b[axis]) {
      const old = hubAt(seed, a.a, a.b);
      a[axis] += Math.sign(b[axis] - a[axis]);
      const next = hubAt(seed, a.a, a.b),
        segment = missionLeg(old, next);
      for (let i = 1; i <= 16; i++) road.push(segment(i / 16));
    }
  };
  if (a.a !== b.a && b.b === 0) {
    walkAxis("b");
    walkAxis("a");
  } else {
    walkAxis("a");
    walkAxis("b");
  }
  road.push(...(end.access ?? [outside(end)]).slice().reverse(), to);
  return road.filter((p, i) => !i || distance(road[i - 1], p) > 0.05);
}
export function planOfficeDay(
  seed: string,
  home: Site,
  sites: Site[],
): OfficeDay {
  const town = sites.filter(
    (s) =>
      !s.village &&
      (s.urban === "metro" ||
        s.floors >= 2 ||
        [4, 5, 7, 10, 11, 12].includes(s.kind)),
  );
  function choose(
    x: number,
    z: number,
    exclude: Site[],
    limit = Infinity,
  ): Site {
    const a = town.filter(
      (s) => !exclude.includes(s) && distance(s, { x, z }) < limit,
    );
    const pool = a.length ? a : town.filter((s) => !exclude.includes(s));
    return (
      (pool.length ? pool : sites.filter((s) => !exclude.includes(s)))
        .slice()
        .sort((a, b) => {
          const cost = (s: Site) =>
            distance(s, { x, z }) +
            (s.landmark === "office" ? 0 : s.urban === "metro" ? 100 : 175);
          return cost(a) - cost(b);
        })[0] ?? home
    );
  }
  const west = choose(-286, -75, [home]),
    east = choose(195, -140, [home, west]),
    south = choose(175, 715, [home, west, east]);
  const archive = choose(
    west.x + 95,
    west.z - 70,
    [home, west, east, south],
    175,
  );
  const group = { west, east, south };
  const district = townDistrictAt(east.x, east.z);
  const mid = (edge: { a: Point; b: Point }): Point => ({
    x: (edge.a.x + edge.b.x) * 0.5,
    z: (edge.a.z + edge.b.z) * 0.5,
  });
  const parkEntry = district?.parks
    .flatMap((park) =>
      district.streets.map((edge) => {
        const p = mid(edge),
          d = distance(p, park),
          k = 4 / (d || 1);
        const cabinet = {
          x: p.x + (park.x - p.x) * k,
          z: p.z + (park.z - p.z) * k,
        };
        return {
          park,
          edge,
          p,
          cabinet,
          cost: distance(east, p) + d,
          valid: d < 41 && shore(cabinet.x, cabinet.z) > 1.5,
        };
      }),
    )
    .filter((p) => p.valid)
    .sort((a, b) => a.cost - b.cost)[0];
  const anchors = officeStops.map((s) =>
    s.venue === "annex" ? archive : group[s.block],
  );
  let prev = home,
    from = interior(home),
    meters = 0,
    parkWalk: Point[] | undefined;
  const len = (path: Point[]) =>
    path.slice(1).reduce((sum, p, i) => sum + distance(path[i], p), 0);
  const stops = officeStops.map((s, i): OfficePoint => {
    const ref = anchors[i],
      inside = s.venue !== "street" && s.venue !== "handoff";
    // The east side of these entrances can contain a crate. Stand on the
    // west side of the door aisle, adjacent to the desk; the old marker is
    // still within the existing 2.8m interaction radius.
    const where = inside
      ? interior(ref, s.venue === "desk" ? -1.0 : 0)
      : s.venue === "street" && parkEntry
        ? parkEntry.cabinet
        : outside(ref, s.venue === "street" ? -5.3 : 4.7);
    let path = parkWalk
      ? parkWalk.slice().reverse().concat(where)
      : officeRoad(seed, prev, ref, from, where);
    parkWalk = undefined;
    if (s.venue === "street" && parkEntry && district) {
      const k = (p: Point) => p.x + ":" + p.z;
      const links = new Map<string, Point[]>();
      for (const { a, b } of district.streets) {
        if (!links.has(k(a))) links.set(k(a), []);
        if (!links.has(k(b))) links.set(k(b), []);
        links.get(k(a))!.push(b);
        links.get(k(b))!.push(a);
      }
      const access = ref.access ?? [ref];
      let route: Point[] | undefined;
      const origins = access.filter((p) => links.has(k(p)));
      for (const first of origins) {
        const q = [first],
          seen = new Map<string, Point | undefined>([[k(first), undefined]]);
        for (let j = 0; j < q.length && !seen.has(k(parkEntry.edge.a)); j++)
          for (const next of links.get(k(q[j])) ?? [])
            if (!seen.has(k(next))) {
              seen.set(k(next), q[j]);
              q.push(next);
            }
        if (!seen.has(k(parkEntry.edge.a))) continue;
        const part: Point[] = [];
        for (let p: Point | undefined = parkEntry.edge.a; p; p = seen.get(k(p)))
          part.push(p);
        const candidate = [
          from,
          ...access.slice(0, access.indexOf(first)),
          ...part.reverse(),
          parkEntry.p,
          where,
        ];
        if (!route || len(candidate) < len(route)) route = candidate;
      }
      if (route) {
        path = route;
        parkWalk = route;
      }
    }
    prev = ref;
    from = where;
    meters += len(path);
    return {
      ...where,
      interior: inside,
      place:
        s.venue === "street" && parkEntry
          ? "Контрольный шкаф · " + parkEntry.park.name
          : s.place,
      title: s.name,
      hint: s.hint,
      line: s.actions[0].prompt,
      action: s.venue === "desk" ? "Сесть за компьютер" : "Открыть задачу",
      path,
    };
  });
  const returnPath = officeRoad(seed, prev, home, from, outside(home));
  meters += len(returnPath);
  return { stops, returnPath, meters, sites: [west, east, south, archive] };
}
export function officeArrow(path: Point[], current: Point, goal: Point) {
  if (distance(current, goal) < 45) return goal;
  return nextRoadPoint(path, current, 75);
}
