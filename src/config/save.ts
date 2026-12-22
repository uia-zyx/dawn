import { officeStops } from "./office";
import { episodeComplete } from "./episode";
import { z } from "zod";
import { initialSupplies, initialVitals } from "./balance";
import { weapons } from "./weapons";
import { weatherTypes } from "./weather";
import { route } from "./route";
import { expeditionLength, initialJourney } from "./expedition";
const num = z.number(),
  flag = z.boolean(),
  items = z.array(z.string());
const point = z.object({
  x: num.min(-1e7).max(1e7),
  z: num.min(-1e7).max(1e7),
});
const body = point.extend({ angle: num, hp: num, step: num });
const vehicle = point.extend({
  angle: num,
  hp: num,
  maxHp: num.positive(),
  color: num,
  speed: num,
  vx: num,
  vz: num,
  hitCD: num,
  exploded: flag.optional(),
  fuel: num.min(0).max(100).default(100),
  style: z.enum(["sedan","pickup","van"]).optional(),
  episodeRole: z.enum(["dacha","cross-traffic"]).optional(),
  wheelsLost: z.int().min(0).max(15).optional(),
  looseWheels: z.array(point.extend({
    height:num, vx:num, vz:num, vy:num, angle:num, spin:num,
    life:num.min(0).max(8), slot:z.int().min(0).max(3),
  })).max(4).optional(),
  fire: num.min(0).max(32).optional(),
  wreckKind: z.enum(["burned","flooded","crushed"]).optional(),
  waterlog: num.min(0).max(1).optional(),
  panels: z.object({front:num.min(0).max(1),rear:num.min(0).max(1),left:num.min(0).max(1),right:num.min(0).max(1)}).optional(),
  mudCoat: num.min(0).max(1).optional(),
  bog: z.object({sink:num.min(0).max(1),last:num.min(-1).max(1),release:num.min(0).max(1.25)}).optional(),
});
const zombie = body.extend({
  type: z.string(),
  flash: num,
  speed: num,
  radius: num,
  attack: num,
  kx: num,
  kz: num,
  dead: flag,
  fallenAt: num.optional(),
  appearanceSeed: z.int().min(0).max(0xffffffff).optional(),
  settled: flag.optional(),
});
export const schema = z.object({
  pet: point.extend({name:z.string().min(1).max(35),angle:num,step:num,hp:num.min(0).max(100),waiting:flag.default(false)}).optional(),
  seen: z.array(z.int().min(0).max(6)).default([]),
  cache: flag.default(false),
  rawWater: num.default(0),
  fish: num.default(0),
  fuelStock: num.min(0).max(60).default(0),
  fires: z.array(point.extend({ until: num, brush: flag.optional(),
    start:num.optional(), origin:point.optional(), ignited:flag.optional(),cells:z.array(point.extend({born:num})).max(240).optional(),nextSpread:num.optional() })).default([]),
  cuts: z.array(z.tuple([z.string(), z.number().min(0).max(3)])).default([]),
  groundWetness: num.min(0).max(1).optional(),
  ruts: z.array(z.tuple([z.string().regex(/^-?\d+,-?\d+$/),num.min(0).max(.42)])).max(45000).default([]),
  layout: z.int().default(3),
  lift: num.min(-2.8).max(2.8).default(0),
  floor: z.int().min(1).max(9).default(1),
  spawnTime: num.default(35),
  version: z.literal(2).default(2),
  seed: z.string().max(40).default("dawn"),
  supplies: z
    .object({
      water: num,
      food: num,
      wood: num,
      parts: num,
      bandages: num,
      fuel: num,
      molotov: z.int().min(0).default(2),
    })
    .default(initialSupplies),
  vitals: z
    .object({ water: num, hunger: num, rest: num, temp: num, bleeding: flag })
    .default(initialVitals),
  openDoors: items.default([]),
  player: body.extend({
    stamina: num,
    meds: num,
    car: z.int(),
    invincible: num,
  }),
  cars: z.array(vehicle),
  choices: z.array(flag).max(route.length - 1),
  journey: z.object({
    version: z.literal(1).default(1),
    choices: z.array(flag).max(expeditionLength),
    stage: z.int().min(0).max(2),
    walked: num.nonnegative().max(1e9),
    driven: num.nonnegative().max(1e9),
  }).default(initialJourney),
  episode:z.object({step:z.int().min(0).max(episodeComplete),office:z.int().min(0).max(officeStops.length).optional(),sheet:z.int().min(0).max(12).optional(),campCheck:flag.optional(),morning:flag.optional(),driveImpact:num.nonnegative().optional()}).nullable().default(null),
  ending: z.string(),
  weapons: z.array(z.tuple([num, num.nullable()])).length(weapons.length),
  currentWeapon: z
    .int()
    .min(0)
    .max(weapons.length - 1),
  elapsed: num.nonnegative(),
  dayTime: num.min(0).max(24),
  kills: num,
  wave: num,
  waveTime: num,
  weatherIndex: z
    .int()
    .min(0)
    .max(weatherTypes.length - 1),
  weatherTime: num,
  generated: items,
  destroyed: items,
  collected: items,
  people: z
    .array(
      body.extend({
        id: z
          .int()
          .min(0)
          .max(Number.MAX_SAFE_INTEGER),
        bunker: flag.optional(),
        camp: flag.optional(),
        dwelling: point.extend({kind:z.enum(["hearth","outlaws"]),id:z.string(),seated:flag}).optional(),
        floor: z.int().min(1).max(9).optional(),
        stair: z.object({lower:z.int().min(1).max(8),direction:z.union([z.literal(-1),z.literal(1)]),
          progress:num.min(0).max(1)}).optional(),
        hostile: flag,
        follow: flag,
        station: point.extend({floor:z.int().min(1).max(9).optional()}).optional(),
        escort: z.object({anchor:point,until:num.nonnegative()}).optional(),
        cooldown: num,
      }),
    )
    .default([]),
  zombies: z.array(zombie),
  resting: z.array(zombie).default([]),
  restingPacked: z.array(z.tuple([
    num,num,num,num,num,z.string(),num,num,num,flag,num.nullable(),flag,
    z.int().min(0).max(0xffffffff).nullable().optional(),
  ])).default([]),
  damage: z.array(z.tuple([z.string(), num])).default([]),
  drops: z.array(point.extend({ life: num, type: z.string() })),
});
export type Snapshot = z.infer<typeof schema>;
