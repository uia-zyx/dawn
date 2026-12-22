import {PointIndex} from "../engine/pointIndex";
import {
  acceptsEscort,
  dangerResponse,
  escortDuration,
  escortIsActive,
  residentRole,
  retreatCandidates,
} from "../config/residents";
import { scriptActor, talkEpisode } from "./episode";
import { storey, world as w } from "../engine/state";
import { atBuilding, blocked, elevation, ruinKey } from "../engine/region";
import { campVoice } from "../config/encounters";
import { bandPatrol, bandProfile } from "../config/bands";
import { angerBand, isBandMember, speakBand } from "./bands";
import { chunks, destroyed } from "../engine/world";
import { stairApproach, stairLane, stepZ } from "../engine/stairPlan";
export const survivorFloor = (s: Survivor) => s.floor ?? 1;
export function survivorHeight(s: Survivor) {
  return (
    storey *
    (s.stair ? s.stair.lower - 1 + s.stair.progress : survivorFloor(s) - 1)
  );
}
import type { Survivor, Point, Zombie } from "../engine/types";
import { route } from "../config/route";
import { voices } from "../config/voices";
import { moveEntity, obstacleAt,vehicleObstacleAt } from "../engine/collision";
import { dist } from "../engine/math";
import { clearLine, groundWaypoint,newGroundRoute } from "./navigation";
import { hurtPlayer } from "./player";
import { killZombie } from "./infected";
import { notify } from "./hud";
import { firing } from "./audio";
import { show, type Action } from "../ui/store";
import { save } from "./save";
import { resumeGame } from "./session";

const voiceFor = (s: Survivor): readonly [string, string] =>
  (s.urban==="lookout"?["Дозорный квартала","Эту дверь мы держим. На площади слышно заражённых, а дворами ещё можно пройти."]:
   s.urban==="resident"?["Житель квартала","Я остаюсь возле дома. По проспекту уже не хожу."]:
   s.dwelling ? campVoice(s.dwelling.kind,s.id) : voices[s.id]) ??
  (s.camp
    ? [
        "Сторож у костра",
        "Садись к огню. Через низину пойдёшь — держись кочек: в камыше плохо видно, кто там шуршит.",
      ]
    : [
        "Дежурный бункера",
        "У нас есть укрытие, но за людьми никто не пришёл. На северной линии радио ещё ловит ответы.",
      ]);
export const roleOf = (s: Survivor) =>
  s.urban==="lookout"?"guard":s.urban==="resident"?"civilian":
  s.dwelling?.kind==="hearth" && s.dwelling.seated ? "civilian" : residentRole(s.id, s.camp, s.bunker, scriptActor(s.id));
const habits = new WeakMap<
  Survivor,
  {
    next: number;
    destination?: Point;
    fleeingUntil: number;
    recheck: number;
    returned: boolean;
    routine?:number;
    route:ReturnType<typeof newGroundRoute>;
  }
>();
const habitsOf = (s: Survivor) => {
  let state = habits.get(s);
  if (!state) {
    state = {
      next: w.elapsed + 2 + (s.id % 8),
      fleeingUntil: 0,
      recheck: 0,
      returned: false,
      route:newGroundRoute(),
    };
    habits.set(s, state);
  }
  s.station ??= { x: s.x, z: s.z, floor: survivorFloor(s) };
  return state;
};
export function stopEscort(s: Survivor) {
  s.follow = false;
  s.escort = undefined;
  s.path = undefined;
  s.nextPath = 0;
  habits.delete(s);
}
export const nameOf = (s: Survivor) =>
  scriptActor(s.id)?.name ?? voiceFor(s)[0].split(",")[0];
export function meet() {
  for (
    let id = 0;
    id <= Math.min(w.survival ? 1 : w.choices.length, route.length - 1);
    id++
  ) {
    if (w.people.some((s) => s.id === id)) continue;
    const point = route[id];
    w.people.push({
      id,
      x: point.x + 1.24,
      z: point.z - 0.44,
      step: 0,
      hp: 100,
      angle: 0,
      hostile: false,
      follow: false,
      cooldown: 0,
    });
  }
}
export function nearbyPerson() {
  if (w.lift || w.player.car) return;
  return w.people
    .filter(
      (s) =>
        onPlayerFloor(s) &&
        dist(s, w.player) < 2.6 &&
        clearLine(w.player, s, 0.06, w.floor),
    )
    .sort((a, b) => dist(w.player, a) - dist(w.player, b))[0];
}
export function speak(s: Survivor) {
  const scripted = scriptActor(s.id);
  if (scripted) return talkEpisode(scripted);
  if(s.hp>0&&isBandMember(s))return speakBand(s);
  w.state = "reading";
  const actions: Action[] = [];
  const end = () => {
    save();
    resumeGame();
  };
  if (s.hp <= 0) {
    if (w.player.meds)
      actions.push([
        "Оказать помощь · 1 аптечка",
        () => {
          w.player.meds--;
          s.hp = 60;
          s.hostile = false;
          end();
        },
      ]);
  } else if (s.hostile) {
    if (w.supplies.food)
      actions.push([
        "Предложить мир · 1 паёк",
        () => {
          w.supplies.food--;
          s.hostile = false;
          end();
        },
      ]);
  } else {
    if (acceptsEscort(roleOf(s), s.hp, s.hostile) || s.escort)
      actions.push([
        s.escort ? "Жди здесь" : "За мной",
        () => {
          if (s.escort) {
            stopEscort(s);
            s.station = { x: s.x, z: s.z, floor: survivorFloor(s) };
          } else {
            habitsOf(s);
            s.follow = true;
            s.escort = {
              anchor: { x: s.x, z: s.z },
              until: w.elapsed + escortDuration,
            };
          }
          end();
        },
      ]);
    if (s.hp < 100 && w.supplies.bandages)
      actions.push([
        "Перевязать · 1 бинт",
        () => {
          w.supplies.bandages--;
          s.hp = Math.min(100, s.hp + 50);
          end();
        },
      ]);
    if (w.vitals.bleeding && s.hp > 50)
      actions.push([
        "Попросить перевязку",
        () => {
          w.vitals.bleeding = false;
          end();
        },
      ]);
  }
  show(
    voiceFor(s)[0] + " · " + Math.ceil(s.hp) + " ОЗ",
    s.hp <= 0
      ? "Нужна аптечка."
      : s.hostile
        ? "Бросай оружие! Есть что предложить?"
        : voiceFor(s)[1] +
          (s.escort
            ? "\nПроведу по району, потом вернусь на пост."
            : acceptsEscort(roleOf(s), s.hp, false)
              ? "\nМогу недолго проводить по району, если нужно."
              : ""),
    [...actions, ["Уйти", resumeGame]],
  );
}
export function wound(s: Survivor, damage: number, attacker = false) {
  if (attacker) {
    if(isBandMember(s))angerBand(s.dwelling!.id,true);
    else if (!s.hostile) notify(nameOf(s) + " открывает ответный огонь");
    s.hostile = true;
    stopEscort(s);
  }
  s.hp = Math.max(0, s.hp - damage);
  s.flash = 0.16;
  if (!s.hp) {
    stopEscort(s);
    notify(nameOf(s) + " ранен · нужна аптечка");
  }
}
export function onPlayerFloor(s: Survivor) {
  return (
    !w.lift &&
    !s.stair &&
    survivorFloor(s) === w.floor &&
    (w.floor === 1 || atBuilding(s) === atBuilding(w.player))
  );
}
function run(s: Survivor, to: Point, dt: number, travellingSpeed?: number) {
  const floor = survivorFloor(s);
  const route=habitsOf(s).route;
  const next=groundWaypoint(s,to,.32,floor,true,route,w.elapsed);
  if(!next)return;
  const {x,z}=next;
  s.angle = Math.atan2(x - s.x, z - s.z);
  const speed = Math.min(
    dist(s, { x, z }) / Math.max(0.001, dt),
    travellingSpeed ?? (dist(s, to) > 6 ? 8.3 : 3.9),
  );
  const fromX = s.x,
    fromZ = s.z;
  const dx=Math.sin(s.angle)*speed*dt,dz=Math.cos(s.angle)*speed*dt;
  if(vehicleObstacleAt(s.x+dx,s.z+dz,.32,floor))return;
  const hit = moveEntity(
    s,
    dx,
    dz,
    0.32,
    floor,
  );
  if (hit?.type === "door") {
    w.openDoors.add(hit.id);
  }
  const moved = Math.hypot(s.x - fromX, s.z - fromZ);
  s.step += moved * 1.9;
  s.moving = moved > 0.002;
}
function transition(s: Survivor, dt: number) {
  const site = atBuilding(s),
    flight = s.stair;
  if (!flight) return false;
  if (!site || destroyed.has(ruinKey(site))) {
    s.floor = 1;
    s.stair = undefined;
    return false;
  }
  flight.progress = Math.min(
    1,
    Math.max(0, flight.progress + flight.direction * dt * 0.71),
  );
  s.x = site.x + stairLane(flight.lower);
  s.z = site.z + stepZ(flight.lower, flight.progress);
  const high = flight.direction > 0;
  s.angle = (flight.lower % 2 === 1) === high ? Math.PI : 0;
  s.moving = true;
  s.step += dt * 8;
  if ((high && flight.progress === 1) || (!high && flight.progress === 0)) {
    s.floor = flight.lower + (high ? 1 : 0);
    s.stair = undefined;
    s.z += s.z === site.z ? -0.33 : 0.33;
    s.path = undefined;
    s.nextPath = 0;
    habitsOf(s).route=newGroundRoute();
  }
  return true;
}
function seekFloor(
  s: Survivor,
  dt: number,
  destination: Point,
  targetLevel: number,
) {
  const site = atBuilding(s),
    target = atBuilding(destination);
  if (site && destroyed.has(ruinKey(site))) {
    s.floor = 1;
    return false;
  }
  const floor = survivorFloor(s);
  if (site && site.floors > 1) {
    const targetFloor = target === site ? targetLevel : 1;
    if (floor === targetFloor) return false;
    const goal = stairApproach(site, floor, targetFloor);
    if (dist(s, goal) > 0.43) {
      run(s, goal, dt);
      return true;
    }
    s.path = undefined;
    s.nextPath = 0;
    s.stair = {
      lower: goal.lower,
      direction: goal.direction,
      progress: goal.start,
    };
    transition(s, dt);
    return true;
  }
  if (floor > 1) {
    s.floor = 1;
    return true;
  }
  if (target && targetLevel > 1) {
    const doors=[...chunks.values()].flatMap(c=>c.objects.filter(o=>o.type==="door"&&o.hp>0&&
      (o.floor??1)===1&&dist(o,target)<target.radius+1.35));
    const door=doors.sort((a,b)=>dist(a,s)-dist(b,s))[0];
    const edge=door??{x:target.x,z:target.z+target.radius};
    const depth=dist(edge,target)||1;
    const goal={x:edge.x+(target.x-edge.x)*1.1/depth,z:edge.z+(target.z-edge.z)*1.1/depth};
    run(s,goal,dt);
    return true;
  }
  return false;
}
function flee(s: Survivor, enemy: Zombie, dt: number) {
  const state = habitsOf(s);
  state.fleeingUntil = w.elapsed + 5.25;
  state.returned = false;
  if (
    state.recheck <= w.elapsed ||
    !state.destination ||
    dist(s, state.destination) < 0.65
  ) {
    const room = atBuilding(s);
    const candidates = retreatCandidates(s, enemy, s.station!, s.id).filter(
      (p) => !blocked(p.x, p.z) && !obstacleAt(p.x, p.z, 0.42, 1),
    );
    // Short, clear escape lanes avoid repeated expensive pathfinding. If
    // blocked, follow the best reachable direction using the local navigator.
    state.destination = candidates.find((p) => (!room||atBuilding(p)!==room)&&
      clearLine(s, p, 0.34, 1)) ?? candidates.find(p=>!room||atBuilding(p)!==room) ??
      candidates[0] ?? {
        x: s.x,
        z: s.z,
      };
    state.recheck = w.elapsed + 0.55 + (s.id % 4) * 0.06;
    s.path = undefined;
    s.nextPath = 0;
  }
  if(seekFloor(s,dt,state.destination!,1))return;
  if (dist(s, state.destination!) > 0.4) run(s, state.destination!, dt, 4.85);
}
function idle(s: Survivor, dt: number) {
  const state = habitsOf(s),
    station = s.station!,
    floor = station.floor ?? 1,
    role = roleOf(s);
  if (!state.returned && state.fleeingUntil > w.elapsed) {
    if (state.destination && dist(s, state.destination) > 0.55)
      run(s, state.destination, dt, 3.8);
    return;
  }
  if (!state.returned || dist(s, station) > 11.5) {
    if (seekFloor(s, dt, station, floor)) return;
    if (dist(s, station) > (s.dwelling?.seated?0.34:0.64)) {
      run(s, station, dt, 2.0);
      return;
    }
    state.returned = true;
    state.destination = undefined;
    state.next = w.elapsed + 3 + (s.id % 6);
  }
  if(isBandMember(s)&&!s.hostile){
    const band=s.dwelling!;
    if(!bandProfile(band.id).patrolling)return;
    const dest=bandPatrol(station,s.id,w.elapsed);
    if(dist(s,dest)>.39&&!blocked(dest.x,dest.z)
      &&!obstacleAt(dest.x,dest.z,.34,1)&&clearLine(s,dest,.29,1))run(s,dest,dt,1.65);
    return;
  }
  if (s.dwelling?.seated && !s.hostile) return;
  if (role === "patient" || (role === "civilian" && [2, 8, 11].includes(s.id)))
    return;
  // Local duty cycle in simulation time: work at station, make a
  // supplies/inspection round, then rest. Threat response interrupts it.
  const day=(w.dayTime+(s.id%7)*.47)%24;
  const phase=day<7||day>=21?0:day<16?1:2;
  if (state.routine!==phase || state.next <= w.elapsed) {
    state.routine=phase;
    state.next = w.elapsed + 10 + (s.id % 8);
    const heading=(s.id%37)*2.399963+(phase===1?.37:phase===2?2.45:0);
    const range=phase===0?0:role==="guard"?2.45:phase===1?4.8:7.0;
    const home=atBuilding(station);
    const candidates=[0,1.1,-1.1,2.4].map(shift=>({
      x:station.x+Math.cos(heading+shift)*range,z:station.z+Math.sin(heading+shift)*range
    }));
    state.destination=candidates.find(p=>(floor===1||atBuilding(p,-.2)===home)&&
      !blocked(p.x,p.z)&&!obstacleAt(p.x,p.z,.43,floor)&&!vehicleObstacleAt(p.x,p.z,.43,floor))??station;
  }
  if (state.destination && dist(s, state.destination) > 0.43)
    run(s, state.destination, dt, role === "guard" ? 1.1 : 1.55);
}

/** Run only NPC responses for a scripted camp; their calm schedule stays with the episode. */
export function updatePeople(dt: number, scriptedOnly = false) {
  if (!scriptedOnly) meet();
  const neighbors=new PointIndex(8,w.zombies);
  for (const s of w.people) {
    const script = scriptActor(s.id);
    if (scriptedOnly && !script) continue;
    if (s.follow && !s.escort) s.follow = false; // old automatic flags never recruit
    if (s.escort && !escortIsActive(s.escort, w.elapsed, s, w.player)) {
      stopEscort(s);
      if (dist(s, w.player) < 16) notify(nameOf(s) + " возвращается на пост.");
    }
    const distance = dist(s, w.player);
    if (s.hp <= 0 || distance > 38) continue;
    habitsOf(s);
    s.cooldown -= dt;
    s.flash = Math.max(0, (s.flash ?? 0) - dt);
    if (!scriptedOnly) s.moving = false;
    if (transition(s, dt)) continue;
    const floor = survivorFloor(s),
      sameFloor = onPlayerFloor(s),
      role = roleOf(s);
    let enemy: Zombie | undefined,
      enemies = 0;
    let nearest = 14;
    const building=atBuilding(s);
    if (floor === 1 || building)
      for(const z of neighbors.near(s.x,s.z,14)){
        if (z.hp <= 0) continue;
        const d = dist(z, s);
        // Upstairs residents hear immediate trouble at their building but
        // cannot aim through the floor. Ground-level vision still respects walls.
        if (floor>1 ? d>Math.min(7,building!.radius)&&atBuilding(z)!==building
          : d >= 14 || !clearLine(s, z, 0.06, 1)) continue;
        if (d < 9) enemies++;
        if (d < nearest) {
          enemy = z;
          nearest = d;
        }
      }
    if (enemy && (floor>1 || dangerResponse(role, s.hp, nearest, enemies) === "flee")) {
      if (nearest < 10.5) flee(s, enemy, dt);
      continue;
    }
    const band = isBandMember(s) ? s.dwelling : undefined;
    const target =
      sameFloor &&
      s.hostile &&
      distance < (band ? 21 : 17) &&
      clearLine(s, w.player, 0.06, floor)
        ? w.player
        : floor===1?enemy:undefined;
    if (target) {
      s.angle = Math.atan2(target.x - s.x, target.z - s.z);
      if (s.cooldown <= 0) {
        s.flash=.12;
        s.cooldown = 0.82 + 0.08 * (s.id % 4);
        if(distance<35)firing(0,(s.x-w.player.x)/18,Math.max(.05,1-distance/35)*.38);
        w.tracers.push({
          x: (s.x + target.x) / 2,
          z: (s.z + target.z) / 2,
          length: dist(s, target),
          angle: s.angle,
          life: 0.13,
          height: elevation(s.x, s.z) + survivorHeight(s) + 1.15,
        });
        if ("radius" in target) {
          target.hp -= 29;
          target.flash = 0.1;
          if (target.hp <= 0) killZombie(target, false);
        } else hurtPlayer(band ? 12 : 8);
        if (w.player.hp <= 0) return;
      }
    } else if(band&&s.hostile&&sameFloor&&dist(band,w.player)<22&&dist(band,s)<22&&distance>3){
      run(s,w.player,dt,2.45);
    } else if (s.escort && seekFloor(s, dt, w.player, w.floor)) continue;
    else if (sameFloor && s.escort && distance > 2.5) run(s, w.player, dt);
    else if (!scriptedOnly && !script) idle(s, dt);
  }
}
