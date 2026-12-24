import type { Car, Point } from "../engine/types";
import { avenues } from "../engine/cityRoutes";
import type { CityStreet } from "../engine/urbanPlan";

export type DachaDrive = {
  park: Point;
  junction: Point;
  exit: Point;
  road: Point;
  cross: Point;
  angle: number;
};
export const projectDrive = (p: Point, origin: Point, d: Point) =>
  (p.x - origin.x) * d.x + (p.z - origin.z) * d.z;

function layout(
  junction: Point,
  road: Point,
  cross: Point,
  length: number,
): DachaDrive {
  const offset = { x: road.z * 1.35, z: -road.x * 1.35 };
  return {
    park: {
      x: junction.x - road.x * length + offset.x,
      z: junction.z - road.z * length + offset.z,
    },
    junction,
    road,
    cross,
    exit: {
      x: junction.x + road.x * 26 + offset.x,
      z: junction.z + road.z * 26 + offset.z,
    },
    angle: Math.atan2(road.x, road.z),
  };
}
export function planDachaDrive(
  home: Point,
  streets: readonly CityStreet[],
  safe: (p: Point) => boolean,
): DachaDrive {
  const network = avenues(streets);
  let best: DachaDrive | undefined,
    score = Infinity;
  for (const legs of network.byNode.values())
    for (const start of legs) {
      if (start.length < 25) continue;
      const through = legs.find(
        (l) => l.length >= 15 && start.x * l.x + start.z * l.z < -0.96,
      );
      if (!through) continue;
      for (const crossing of legs) {
        if (
          crossing.length < 12 ||
          Math.abs(crossing.x * start.x + crossing.z * start.z) > 0.15
        )
          continue;
        const road = { x: -start.x, z: -start.z },
          cross = { x: crossing.x, z: crossing.z };
        const nextLeg = (
          network.byNode.get(start.to.x + "," + start.to.z) ?? []
        ).find((l) => l.x * start.x + l.z * start.z > 0.97);
        const length = start.length + (nextLeg?.length ?? 0);
        const targets =
          length >= 70
            ? [Math.min(83, length - 5), Math.min(38, start.length - 4)]
            : [Math.min(38, start.length - 4)];
        for (const meters of targets) {
          const next = layout(start.from, road, cross, meters);
          const dry = [
            next.park,
            next.junction,
            {
              x: next.junction.x + cross.x * 11,
              z: next.junction.z + cross.z * 11,
            },
            {
              x: next.junction.x + road.x * 10,
              z: next.junction.z + road.z * 10,
            },
            ...Array.from({ length: Math.floor(meters / 6) }, (_, i) => ({
              x: next.park.x + road.x * (i + 1) * 6,
              z: next.park.z + road.z * (i + 1) * 6,
            })),
          ].every(safe);
          if (!dry) continue;
          const rank =
            Math.hypot(next.park.x - home.x, next.park.z - home.z) +
            (start.main ? 0 : 8) -
            (meters >= 65 ? 29 : 0);
          if (rank < score) {
            score = rank;
            best = next;
          }
        }
      }
    }
  if (best) return best;
  // Sparse maps still have directed streets, but not every road has a junction.
  // Choose a dry straight segment and let the van merge from its shoulder.
  for (const street of network.all) {
    if (street.length < 44) continue;
    const mid = {
      x: (street.from.x + street.to.x) * 0.5,
      z: (street.from.z + street.to.z) * 0.5,
    };
    const road = { x: street.x, z: street.z };
    for (const side of [-1, 1]) {
      const next = layout(
        mid,
        road,
        { x: road.z * side, z: -road.x * side },
        22,
      );
      const verge = {
        x: mid.x + next.cross.x * 10,
        z: mid.z + next.cross.z * 10,
      };
      if (![next.park, mid, verge].every(safe)) continue;
      const rank = Math.hypot(next.park.x - home.x, next.park.z - home.z);
      if (rank < score) {
        score = rank;
        best = next;
      }
    }
  }
  return (
    best ??
    layout(
      { x: home.x + 29, z: home.z + 9 },
      { x: 1, z: 0 },
      { x: 0, z: 1 },
      21,
    )
  );
}

type Footprint = Pick<Car, "x" | "z" | "angle" | "style">;
export function roadCrashContact(a: Footprint, b: Footprint) {
  const axis = (c: Footprint) => ({
    x: Math.sin(c.angle),
    z: Math.cos(c.angle),
  });
  const f = axis(a),
    g = axis(b),
    s = { x: f.z, z: -f.x },
    t = { x: g.z, z: -g.x };
  const support = (d: Point, forward: Point, side: Point, long: number) =>
    Math.abs(d.x * forward.x + d.z * forward.z) * long +
    Math.abs(d.x * side.x + d.z * side.z) * 0.98;
  return [f, g, s, t].every(
    (d) =>
      Math.abs(projectDrive(b, a, d)) <=
      support(d, f, s, a.style === "van" ? 2.18 : 2.06) +
        support(d, g, t, b.style === "van" ? 2.18 : 2.06),
  );
}

export function approachCrossing(p: Point, velocity: Point, plan: DachaDrive) {
  const along = projectDrive(p, plan.junction, plan.road);
  const pace = projectDrive(velocity, { x: 0, z: 0 }, plan.road);
  const side = Math.abs(
    projectDrive(p, plan.junction, { x: plan.road.z, z: -plan.road.x }),
  );
  return (
    Math.abs(along) >= 2.5 &&
    Math.abs(along) <= 15.5 &&
    along * pace < 0 &&
    Math.abs(pace) >= 2 &&
    side < 3.75
  );
}

// Keep ordinary traffic yielding on the one lane used by the story drive.
export function dachaTrafficLane(p: Point, plan: DachaDrive) {
  const before = projectDrive(p, plan.park, plan.road);
  const end = projectDrive(plan.junction, plan.park, plan.road) + 5.2;
  const side = Math.abs(
    projectDrive(p, plan.park, { x: plan.road.z, z: -plan.road.x }),
  );
  return before > -4 && before < end && side < 1.78;
}

// The save may be from an earlier build: the burned hull was already
// rendered as a wreck even if its remaining hit points were positive.
export type DachaCondition = Pick<Car,"hp"|"wreckKind"|"fire"|"exploded"|"waterlog"|"fuel">;
export function dachaCrashWreck(car:DachaCondition) {
  return (car.fire??0)>0 || car.wreckKind==="burned" ||
    car.wreckKind==="crushed" || car.hp<=0 || !!car.exploded;
}
export function dachaUnavailable(car:DachaCondition) {
  return dachaCrashWreck(car) || car.fuel<=0 || (car.waterlog??0)>.86 ||
    car.wreckKind==="flooded";
}

/** One description drives the objective, map route and Q/E guidance.
 * A stalled car remains the target instead of a distant unreachable exit. */
export function dachaGuidance(car:DachaCondition|undefined,seated:boolean,impact=false){
  if(impact)return {traveling:false,place:"Авария",hint:"Авария уже произошла. Продолжение сюжета.",contact:"Авария уже произошла. Продолжение сюжета."};
  if(car&&dachaUnavailable(car)){
    const reason=(car.fire??0)>0?"Машина горит.":dachaCrashWreck(car)?"Машина разбита.":
      (car.waterlog??0)>.86||car.wreckKind==="flooded"?"Двигатель залит.":"Топливо закончилось.";
    const hint=reason+" "+(seated?"[E] выйдите из машины. ":(car.fire??0)>0?"Отойдите от огня. ":"")+"[J] верните машину на парковку или продолжите сюжет.";
    return {traveling:false,place:"Машина не на ходу",hint,contact:hint};
  }
  return seated?{
    traveling:true,place:"Дорога на дачу",
    hint:"Езжайте по полосе к выезду: [W] газ, [A/D] руль, [Пробел] тормоз. Следите за перекрёстком.",
    contact:"Езжайте к выезду из города",
  }:{
    traveling:false,place:"Машина у обочины",
    hint:"Подойдите к синей машине и сядьте за руль [E].",
    contact:"Подойдите к синей машине и сядьте [E]",
  };
}
