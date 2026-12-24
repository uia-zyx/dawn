import type { VoxelBatch } from "./render";
export interface Point {
  x: number;
  z: number;
}
export interface Car extends Point {
  urbanWreck?:boolean;
  episodeRole?: "dacha" | "cross-traffic";
  wheel?: number;
  steer?: number;
  braking?: boolean;
  angle: number;
  color: number;
  speed: number;
  vx: number;
  vz: number;
  hp: number;
  maxHp: number;
  hitCD: number;
  exploded?: boolean;
  fuel: number;
  style?: import("../config/offroad").VehicleStyle;
  mudCoat?: number;
  bog?: import("../config/offroad").Bog;
  panels?: import("../config/vehiclePhysics").Panels;
  waterlog?: number;
  heightOffset?: number;
  wheelsLost?: number;
  looseWheels?: import("../config/vehiclePhysics").LooseWheel[];
  fire?: number;
  wreckKind?: "burned" | "flooded" | "crushed";
  flooded?: boolean;
}
export interface Person extends Point {
  angle: number;
  hp: number;
  step: number;
  moving?: boolean;
  outfit?: number;
  appearanceSeed?: number;
  type?: string;
  flash?: number;
}
export interface Survivor extends Person {
  id: number;
  urban?: "resident"|"lookout";
  bunker?: boolean;
  camp?: boolean;
  dwelling?: import("../config/encounters").Dwelling;
  floor?: number;
  stair?: { lower:number; direction:number; progress:number };
  hostile: boolean;
  follow: boolean;
  station?: Point & { floor?: number };
  escort?: import("../config/residents").Escort;
  cooldown: number;
  nextPath?: number;
  path?: number[][];
}
export interface Player extends Person {
  stamina: number;
  meds: number;
  car: Car | null;
  invincible: number;
}
export interface Zombie extends Person {
  type: string;
  flash: number;
  speed: number;
  radius: number;
  attack: number;
  kx: number;
  kz: number;
  dead: boolean;
  fallenAt?: number;
  settled?: boolean;
  memory?: number;
  last?: Point;
  path?: number[][];
  repath?: number;
}
export interface Particle extends Point {
  y: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  color: number;
  size: number;
}
export interface Tracer extends Point {
  height?: number;
  pitch?: number;
  angle: number;
  length: number;
  life: number;
}
export interface Drop extends Point {
  life: number;
  type: string;
  id?: string;
}
export type CityPaving = Point & {w:number;d:number;height:number;color:number;turf:boolean};
export type RoadDecal = Point & {width:number;length:number;angle:number;color:number;paint:boolean};
export interface Chunk {
  // Procedural values shared by ground, vegetation and water. Mutable ruts,
  // trenches and fires are layered on top instead of invalidating the samples.
  groundSamples: ReturnType<typeof import("./region").terrain>[];
  corners: ReturnType<typeof import("./region").terrain>[];
  land?: import("@babylonjs/core/Meshes/mesh").Mesh;
  water?: import("@babylonjs/core/Meshes/mesh").Mesh;
  tiles: number[];
  x0: number;
  z0: number;
  key: string;
  objects: Prop[];
  ground: number[][];
  roadDecals?:RoadDecal[];
  cityPaving?:CityPaving[];
  legacyBridge?:import("./legacyBridgeVisual").BridgeCell[];
  batch?: VoxelBatch;
  dirty: boolean;
  visualReady?: boolean;
}
export interface Prop extends Point {
  facade?: import("./urbanArchitecture").UrbanSkin;
  floor?: number;
  w: number;
  d: number;
  height: number;
  type: string;
  id: string;
  hp: number;
  maxHp: number;
  chunk: Chunk;
  color: number;
}
