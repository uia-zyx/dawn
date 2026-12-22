import {medicalFixtures} from "../config/campWardArt";
import { planDachaDrive, type DachaDrive } from "../config/dachaDrive";
import { campBasin } from "./massifs";
import { planOfficeDay, type OfficeDay } from "./officeLayout";
import { sites, shore, roadDistance, terrain, urbanDistricts, townDistrictAt, setCampBasin, type Site } from "./region";
import { route } from "../config/route";
import { sample, seedKey } from "./scenery";
import type { Point } from "./types";
import { episodeBeats } from "../config/episode";

type Mark = Point & (typeof episodeBeats)[number];
export type CampProp = Point & {
  type: string;
  w: number;
  d: number;
  h: number;
  color: number;
};
export type EpisodeActor = Point & {
  id: number;
  name: string;
  line: string;
  walk?: Point;
  patient?: boolean;
};
export const actorStart = 8600000;
const clamp = (t: number, a: number, b: number) => Math.max(a, Math.min(t, b));
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const point = (x: number, z: number) => ({ x, z });
const door = (s: Site) => point(s.x, s.z + s.radius + 4);
export let episodeMap:
  | {
      goals: Mark[];
      home: Point;
      refuge: Point;
      center: Point;
      props: CampProp[];
      city: EpisodeActor[];
      camp: EpisodeActor[];
      infected: Point[];
      cars: Point[];
      office:OfficeDay;
      drive:DachaDrive;
    }
  | undefined;

export function planEpisode(seed: string, aftermath=false) {
  setCampBasin();
  const town = sites.filter((s) => Math.hypot(s.x, s.z) < 610 && !s.village);
  const local = (town.length >= 8 ? town : sites).filter((s) => !s.village);
  const house =
    local
      .filter((s) => s.kind >= 14)
      .sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0] ??
    local[0];
  const office=planOfficeDay(seed,house,sites);
  const shop=office.sites[0];
  const home = point(house.x, house.z + house.radius - 2);
  const work = office.stops[0];
  const cross = door(house);
  const district = townDistrictAt(home.x,home.z) ?? [...urbanDistricts.values()][0];
  const safeDrive=(p:Point)=>shore(p.x,p.z)>2.1 &&
    !local.some(site=>Math.max(Math.abs(site.x-p.x),Math.abs(site.z-p.z))<site.radius+1.6);
  const former=district?.openingStreets&&planDachaDrive(cross,district.openingStreets,safeDrive);
  const liveCorridor=(candidate:DachaDrive)=>{
    const stillRoad=(p:Point)=>shore(p.x,p.z)>.6&&roadDistance(p.x,p.z)<3.05&&
      !local.some(s=>Math.max(Math.abs(s.x-p.x),Math.abs(s.z-p.z))<s.radius+.9);
    const length=(candidate.junction.x-candidate.park.x)*candidate.road.x+
      (candidate.junction.z-candidate.park.z)*candidate.road.z;
    for(let i=0;i<=length+10;i+=1.25)if(!stillRoad({
      x:candidate.park.x+i*candidate.road.x,z:candidate.park.z+i*candidate.road.z,
    }))return false;
    for(let i=0;i<=15;i+=1.25)if(!stillRoad({
      x:candidate.junction.x+i*candidate.cross.x,z:candidate.junction.z+i*candidate.cross.z,
    }))return false;
    return true;
  };
  // Older saves can already contain the parked car from the original grid.
  // Prefer that exact scenic route, provided the actual current map still
  // has both approach lanes after secondary neighborhoods were shaped.
  const drive = former&&liveCorridor(former)?former:planDachaDrive(cross,district?.streets??[],safeDrive);
  const rnd = seedKey(seed);
  const stop = route[0];
  const sizeX = 27,
    sizeZ = 25;
  let center = point(stop.x + 95, stop.z - 25),
    best = -Infinity;
  for (let i = 0; i < 180; i++) {
    const a = sample(rnd, i, 167, 73) * Math.PI * 2;
    const r = 74 + sample(rnd, i, 168, 75) * 113;
    const p = point(
      Math.round(stop.x + Math.cos(a) * r),
      Math.round(stop.z + Math.sin(a) * r),
    );
    let clear = 50,
      bumpy = 0,
      roads = 0;
    for (const dx of [-sizeX, -14, 0, 14, sizeX])
      for (const dz of [-sizeZ, -12, 0, 12, sizeZ]) {
        const x = p.x + dx,
          z = p.z + dz;
        clear = Math.min(clear, shore(x, z));
        bumpy += terrain(x, z).h;
        if (roadDistance(x, z) < 3.8) roads++;
      }
    const encroaching = sites.filter(
      (s) =>
        Math.abs(p.x - s.x) < sizeX + s.radius + 7 &&
        Math.abs(p.z - s.z) < sizeZ + s.radius + 7,
    ).length;
    const score =
      clamp(clear, -12, 25) * 2.5 -
      bumpy * 0.67 -
      roads * 3 -
      encroaching * 100 -
      r * 0.045;
    if (score > best) {
      best = score;
      center = p;
    }
  }
  const cr = (x: number, z: number) => point(center.x + x, center.z + z);
  const refuge = cr(-14, -10);
  const clinic = cr(-10.2, -6.5);
  const log = cr(11.25, -8.5);
  const trail = cr(0, 29);
  const near = Array.from({ length: 16 }, (_, i) => {
    const a = (i * Math.PI) / 8,
      r = 42 + (i % 3) * 3;
    const p = cr(Math.sin(a) * r, Math.cos(a) * r);
    const score =
      Math.min(15, shore(p.x, p.z)) * 3 -
      terrain(p.x, p.z).h * 6 -
      Math.abs(p.z - (center.z + 42)) * 0.29 -
      distance(p, stop) * 0.08 -
      sites.filter((s) => distance(s, p) < s.radius + 5).length * 100;
    return { p, score };
  }).sort((a, b) => b.score - a.score)[0].p;
  const clues = point(near.x + 2.9, near.z + 0.5);
  const props: CampProp[] = [];
  const place = (
    type: string,
    p: Point,
    w: number,
    d: number,
    h: number,
    color: number,
  ) => props.push({ ...p, type, w, d, h, color });
  for (const z of [-25, 25]) {
    for (let x = -25.5; x <= 25.5; x += 3) {
      if (Math.abs(x) < 4.4) continue;
      place("storyFence", cr(x, z), 3.02, 0.29, 2.1, 0x697568);
    }
    place(
      z < 0 ? "storyMainGate" : "storyHatch",
      cr(0, z),
      9.03,
      0.32,
      2.25,
      0x676956,
    );
    place(
      "storySign",
      cr(5.3, z + 1.3),
      1.25,
      0.25,
      1.9,
      z < 0 ? 0xab8b49 : 0x9ca892,
    );
  }
  for (const x of [-27, 27])
    for (let z = -23.5; z <= 23.5; z += 3)
      place("storyFence", cr(x, z), 0.29, 3.02, 2.1, 0x697568);
  function tent(x: number, z: number, w: number, d: number, col: number) {
    const hw = w / 2,
      hd = d / 2;
    place("storyTent", cr(x, z - hd), w, 0.26, 2.55, col);
    for (const side of [-1, 1]) {
      place("storyTent", cr(x + side * hw, z), 0.25, d, 2.55, col);
      place(
        "storyTent",
        cr(x + side * (hw / 2 + 1.0), z + hd),
        hw - 1.95,
        0.25,
        2.55,
        col,
      );
    }
    place("storyTentTop", cr(x, z), w, d, 2.5, col);
  }
  tent(-14, -9, 13, 12, 0x939882);
  tent(12, -10, 11, 13, 0x727d67);
  tent(-15, 10, 12, 10, 0x737056);
  tent(15, 10, 13, 10, 0x797f64);
  tent(0, -14, 8, 7, 0x9a8b69);
  for (const [x, z] of [
    [-18, -11],
    [-18, -7],
    [-14, -12],
    [-10, -11],
    [-10, -7],
    [-17, 8],
    [-13, 8],
  ]) {
    place("bed", cr(x, z), 1.6, 2.1, 0.85, 0xb7bd9c);
  }
  for(const f of medicalFixtures)place(f.type,cr(f.x,f.z),f.w,f.d,f.h,f.color);
  place("table", cr(13.55, -10), 2.1, 1.12, 1.18, 0x675a44);
  for (const x of [-24, 24])
    for (const z of [-21, 21])
      place("storyTower", cr(x, z), 2.8, 2.8, 5.2, 0x677364);
  for (const [x, z] of [
    [-6, 9],
    [7, 10],
    [-5, 13],
    [9, -1],
    [0, 9],
  ])
    place("storySupplies", cr(x, z), 2.0, 1.45, 1.2, 0x77734e);
  place("storyQuarantine", cr(11, 18.3), 7.2, 0.3, 2.3, 0x7d8470);
  place("storyQuarantine", cr(11, 23.2), 7.2, 0.3, 2.3, 0x7d8470);
  for (const x of [7.4, 14.6])
    place("storyQuarantine", cr(x, 20.75), 0.3, 5.2, 2.3, 0x7d8470);
  place("storyWreck", near, 4.2, 2.2, 1.65, 0x81766b);
  for (let i = 0; i < 15; i++) {
    const a = sample(rnd, i, 23, 47) * Math.PI * 2,
      r = 3 + sample(rnd, i, 22, 47) * 6;
    if (i < 10)
      place(
        "storyRubble",
        point(near.x + Math.cos(a) * r, near.z + Math.sin(a) * r),
        0.64,
        0.57,
        0.3,
        0x6d6053,
      );
    const p = point(
      cross.x + sideways(i) * 3.1,
      cross.z + 2 + Math.floor(i / 5) * 2.5,
    );
    place("storyRubble", p, 0.55, 0.72, 0.28, 0x77716b);
  }
  const f = (s: Site, x: number, z: number) =>
    point(s.x + x, s.z + s.radius + z);
  const city = [
    {
      name: "Соседка Лариса",
      line: "Доброе утро! Вечером у подъезда не задерживайся, обещали дождь.",
      ...f(house, 4.7, 1.8),
      walk: f(house, 10, 4),
    },
    {
      name: "Почтальон",
      line: "Знаете, где тут второй подъезд? У меня посылка.",
      ...f(house, -6.4, 2.5),
      walk: f(house, -10.7, 4.8),
    },
    {
      name: "Диспетчер Света",
      line: "На сегодня одна заявка по щитку. Вечером можешь идти домой.",
      x: shop.x + 1.3,
      z: work.z - 1,
    },
    {
      name: "Дворник Артём",
      line: "На перекрёстке опять мигает светофор. Обещали починить после смены.",
      ...f(shop, -4.5, 2.2),
      walk: f(shop, -9.6, 4.1),
    },
    ...office.sites.slice(1).map((s,i)=>({
      name:["Дежурная Мира","Диспетчер Лев","Архивариус Олег"][i],
      line:["Полевые отчёты оставляйте на стойке; связь сегодня шумит.","Пока нет подписи, запрос на объезд не закроется.","Утренние папки лежат в другой секции, не в вечерней." ][i],
      x:s.x-1.6,z:s.z+s.radius-3.1,
    })),
    ...sites
      .filter((s) => s !== house && s !== shop && s.urban==="metro" && (distance(s,house)<160 || office.sites.some(q=>distance(q,s)<125)))
      .slice(0, 34)
      .map((s, i) => ({
        name: ["Прохожий", "Рабочая", "Продавец", "Жительница квартала"][i % 4],
        line: [
          "Спешу на смену.",
          "До вечера!",
          "Привезли свежий хлеб.",
          "Не подскажешь, который час?",
        ][i % 4],
        ...f(s, 5, 3),
        walk: f(s, -5, 3),
      })),
  ].map((a, i) => ({ ...a, id: actorStart + i }));
  const camp = [
    {
      name: "Нина",
      line: "Медпункт остаётся открытым. Только не распахивай главные ворота.",
      ...cr(-9.1, -6.7),
    },
    {
      name: "Пациент Аркадий",
      line: "На городской площади мы ждали автобуса. Потом люди побежали, а сирена всё выла.",
      ...cr(-17.7, -10.6),
      patient: true,
    },
    {
      name: "Пациентка Оля",
      line: "В палате рядом звала мама. Мне сказали не выходить, пока она сама не войдёт.",
      ...cr(-17.7, -6.9),
      patient: true,
    },
    {
      name: "Пациент Виктор",
      line: "До лагеря добрался пешком. На заправке уже никого не осталось.",
      ...cr(-14, -12.1),
      patient: true,
    },
    {
      name: "Пациентка Дарья",
      line: "Сколько времени прошло? У меня все часы дома.",
      ...cr(-10, -11),
      patient: true,
    },
    {
      name: "Дежурный Степан",
      line: "Через главные ворота пока никого не выпускаем. За южным забором вчера слышали движение.",
      ...cr(4, -22),
      walk: cr(-4, -22),
    },
    {
      name: "Волонтёр",
      line: "Разнеси питьевую воду по палаткам, если останешься. Ночью опять выключат свет.",
      ...cr(-4, 7),
      walk: cr(1, 11),
    },
    {
      name: "Санитар",
      line: "В изоляторе тот человек, которого привезли с трассы. Забор не открывать.",
      ...cr(3, 19.5),
      walk: cr(5.6, 19.5),
    },
    {
      name: "Пациентка Жанна",
      line: "Автобус увёз остальных в темноту. Кто-то на станции обещал, что вернутся.",
      ...cr(-17, 8),
      patient: true,
    },
  ].map((a, i) => ({ ...a, id: actorStart + 100 + i }));
  const infected = [
    cr(11, 20.7),
    cr(-8, 31),
    cr(14, 32),
    point(near.x + 8, near.z - 4),
    point(near.x - 5, near.z + 8),
  ];
  const cars = [
    f(house, -8.8, 5.2),
    f(shop, 6.4, 3.8),
    ...local
      .filter((s) => distance(s, house) < 170 && s.kind >= 14 && s !== house)
      .slice(0, 9)
      .map((s) => f(s, -4.5, 5.2)),
  ];
  const goals = [work, drive.park, clinic, log, trail, clues].map((p, i) => ({
    ...p,
    ...episodeBeats[i],
  }));
  episodeMap = {
    goals,
    home,
    refuge,
    center,
    props,
    city,
    camp,
    infected,
    cars,
    office,
    drive,
  };
  setCampBasin(campBasin(center,trail,clues,stop),aftermath);
  return episodeMap;
}
function sideways(i: number) {
  return (i % 5) - 2;
}

export function introCampGround(x: number, z: number) {
  const c = episodeMap?.center;
  if (!c) return 0;
  const dx = Math.abs(x - c.x),
    dz = Math.abs(z - c.z);
  // A prepared camp pad flattens only the footprint and eases back into the hill.
  return Math.max(0, Math.min(1, (34 - dx) / 5, (32 - dz) / 5));
}
