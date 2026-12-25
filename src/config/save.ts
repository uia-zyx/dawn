import { readPendingScene } from "./pendingScene";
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
const coordinate=num.min(-1e7).max(1e7);
const point=z.object({x:coordinate,z:coordinate});
const range=(v:number,lo:number,hi:number)=>Math.min(hi,Math.max(lo,v));
const body = point.extend({ angle: num, hp: num, step: num });
const vehicle = point.extend({
  angle: num,
  hp: num,
  maxHp: num.positive().max(4096),
  color: num,
  speed: num,
  vx: num,
  vz: num,
  hitCD: num,
  exploded: flag.optional(),
  fuel: num.min(0).max(100).default(100),
  style: z.enum(["sedan","pickup","van"]).optional(),
  urbanWreck:flag.optional(),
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
}).overwrite(c=>{c.hp=range(c.hp,0,c.maxHp);return c;});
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
  flashlight: flag.default(false),
  pet: point.extend({name:z.string().min(1).max(35),angle:num,step:num,hp:num.min(0).max(100),waiting:flag.default(false)}).optional(),
  discoveries:z.array(point.extend({id:z.string().regex(/^-?\d+:-?\d+$/),kind:z.enum(["book","supply","signal","trail"]),
    variant:z.int().min(0).max(3),destination:point,state:z.union([z.literal(0),z.literal(1),z.literal(2)])})).max(2048).default([]),
  seen: z.array(z.int().min(0).max(6)).default([]),
  cache: flag.default(false),
  rawWater: num.default(0),
  fish: num.default(0),
  fuelStock: num.min(0).max(60).default(0),
  fires: z.array(point.extend({ until: num, brush: flag.optional(),
    start:num.optional(), origin:point.optional(), ignited:flag.optional(),cells:z.array(point.extend({born:num})).max(240).optional(),nextSpread:num.optional(),
    spreadStarted:num.nonnegative().optional(),spreadBurned:z.int().min(0).max(960).optional() })).max(300).default([]),
  vegetationClock:num.nonnegative().default(0),
  grassRecovery:z.array(z.tuple([z.string().regex(/^-?\d+,-?\d+$/),z.enum(["flat","ash"]),num.nonnegative()])).max(70000).default([]),
  cuts: z.array(z.tuple([z.string(), z.number().min(0).max(3)])).default([]),
  groundWetness: num.min(0).max(1).optional(),
  tireTracks: z.array(z.tuple([z.string().regex(/^-?\d+,-?\d+$/),num.min(0).max(.19),num.min(0).max(1),z.union([z.literal(0),z.literal(1)])])).max(70000).default([]),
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
    car: num,
    invincible: num,
  }).overwrite(p=>{
    p.hp=range(p.hp,0,100);
    p.stamina=range(p.stamina,0,100);
    p.meds=range(Math.floor(p.meds),0,100000);
    p.invincible=range(p.invincible,0,60);
    return p;
  }),
  cars: z.array(vehicle).max(60000),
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
  pendingScene: z.unknown().optional(),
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
  generated: items.max(800000),
  destroyed: items.max(800000),
  collected: items.max(800000),
  people: z
    .array(
      body.extend({
        id: z
          .int()
          .min(0)
          .max(Number.MAX_SAFE_INTEGER),
        urban:z.enum(["resident","lookout"]).optional(),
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
    .max(75000).default([]),
  zombies: z.array(zombie).max(50000),
  resting: z.array(zombie).max(500000).default([]),
  restingPacked: z.array(z.tuple([
    coordinate,coordinate,num,num,num,z.string(),num,num,num,flag,num.nullable(),flag,
    z.int().min(0).max(0xffffffff).nullable().optional(),
  ])).max(500000).default([]),
  damage: z.array(z.tuple([z.string(), num])).default([]),
  drops: z.array(point.extend({ life: num, type: z.string() })).max(50000),
}).overwrite((state)=>{
  // Legacy saves may contain overdrawn stamina, over-healed cars or stale
  // array indices. Repair only inconsistent values; preserve all story fields.
  const p=state.player;
  for(const person of state.people)person.hp=range(person.hp,0,100);
  const c=Number.isSafeInteger(p.car)?state.cars[p.car]:undefined;
  if(!c||c.exploded||c.hp<=0)p.car=-1;
  state.pendingScene=readPendingScene(state.pendingScene,state);
  return state;
});
export type Snapshot = z.infer<typeof schema>;

/** v1 files only had a subset of weapons and pre-v2 chunk identifiers. */
export function parseSave(input:unknown,legacy=false):Snapshot{
  if(input&&typeof input==="object"&&!Array.isArray(input)){
    const raw=input as Record<string,unknown>;
    for(const [key,limit] of Object.entries({
      cars:60000,people:75000,zombies:50000,resting:500000,restingPacked:500000,
      generated:800000,destroyed:800000,collected:800000,drops:50000
    })){
      const list=raw[key];
      if(Array.isArray(list)&&list.length>limit)throw new Error("Save exceeds safe entity bounds");
    }
    if(legacy||raw.version===1){
      const oldWeapons=Array.isArray(raw.weapons)?raw.weapons:[];
      return schema.parse({...raw,version:2,layout:3,generated:[],destroyed:[],
        weapons:weapons.map((w,i)=>oldWeapons[i]??[w.ammo,Number.isFinite(w.reserve)?w.reserve:null])});
    }
  }
  return schema.parse(input);
}
