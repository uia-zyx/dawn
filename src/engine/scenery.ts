import type { Point } from "./types";
import { scaleColor } from "../config/polish";

export type Block = [x: number, y: number, z: number, w: number, h: number, d: number, color: number, angle?: number];
export type Equipment = "tractor" | "combine" | "wreck" | "military-truck" | "tracked-wreck";
export function isEquipment(value: string): value is Equipment {
  return ["tractor", "combine", "wreck", "military-truck", "tracked-wreck"].includes(value);
}
export function equipmentFootprint(kind: Equipment) {
  const size: Record<Equipment, [number, number]> = {
    tractor: [2.4, 4], combine: [4.1, 5.2], wreck: [2.3, 4.2],
    "military-truck": [2.65, 5.8], "tracked-wreck": [3.1, 4.8],
  };
  return size[kind];
}
export function seedKey(seed: string) {
  let n = 2166136261;
  for (let i=0;i<seed.length;i++) n = Math.imul(n ^ seed.charCodeAt(i), 16777619);
  return n;
}
export function sample(seed: number, x: number, z: number, lane = 0) {
  let n = seed ^ Math.imul(Math.floor(x * 16), 0x9e3779b1)
    ^ Math.imul(Math.floor(z * 16), 0x85ebca6b) ^ Math.imul(lane+1, 0xc2b2ae35);
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

export type Field = Point & { halfX: number; halfZ: number; crop: "wheat" | "stubble" | "green"; vertical: boolean; };
export const fieldCell = 96;
export function fieldInCell(seed: number, a: number, b: number): Field | undefined {
  if (sample(seed, a, b, 0) < .35) return;
  return {
    x: a * fieldCell + 48 + Math.floor(sample(seed,a,b,1) * 14 - 7) + .5,
    z: b * fieldCell + 48 + Math.floor(sample(seed,a,b,2) * 14 - 7) + .5,
    halfX: 20 + Math.floor(sample(seed,a,b,3) * 12),
    halfZ: 18 + Math.floor(sample(seed,a,b,4) * 12),
    crop: (["wheat", "stubble", "green"] as const)[Math.floor(sample(seed,a,b,5) * 3)],
    vertical: sample(seed,a,b,6) > .5,
  };
}
export function containsField(f: Field | undefined, x:number, z:number) {
  return f && Math.abs(x-f.x)<f.halfX && Math.abs(z-f.z)<f.halfZ ? f : undefined;
}
export function fieldAt(seed: number, x: number, z: number) {
  return containsField(fieldInCell(seed, Math.floor(x/fieldCell), Math.floor(z/fieldCell)),x,z);
}
type ArableTerrain={edge:number; road:number; h:number; wet:boolean; surface?:string; urban?:boolean};
export function arable(t: ArableTerrain) {
  // Parks, civic paving and undeveloped pockets within a city are not farms.
  return !t.urban && !t.surface && t.edge > 3 && t.road > 5.5 && t.h < 2.8 && !t.wet;
}
export function fieldMachinery(field:Field, terrainAt:(x:number,z:number)=>ArableTerrain,
    clear:(x:number,z:number)=>boolean) {
  const machines:Array<Point&{kind:"tractor"|"combine"}>=[];
  for(const [index,kind] of (["tractor","combine"] as const).entries()) {
    const [w,d]=equipmentFootprint(kind);
    // Test the footprint and center, including dry ground, crops, setbacks,
    // paths and any urban border. All chunks choose the same candidate.
    for(const offset of [0,-5,5,-11,11]) {
      const x=field.vertical ? field.x+offset+(index?7:-7) : field.x+(index?1:-1)*(field.halfX-4);
      const z=field.vertical ? field.z+(index?1:-1)*(field.halfZ-4) : field.z+offset+(index?6:-6);
      if(![-w/2,0,w/2].every(dx=>[-d/2,0,d/2].every(dz=>
        containsField(field,x+dx,z+dz)&&arable(terrainAt(x+dx,z+dz))&&clear(x+dx,z+dz))))continue;
      machines.push({kind,x,z});
      break;
    }
  }
  return machines;
}
/** Continuous plough-row profile used by both soil color and the physical
 * terrain lattice. Variation follows the field, not each individual chunk. */
export function fieldRowProfile(f:Field,x:number,z:number){
  const across=f.vertical?x:z,along=f.vertical?z:x;
  const phase=across*Math.PI*.5 + Math.sin(along*.11+f.x*.013+f.z*.017)*.13;
  return .5+.5*Math.sin(phase);
}
export function fieldRidge(f:Field,x:number,z:number){
  const edge=Math.min(f.halfX-Math.abs(x-f.x),f.halfZ-Math.abs(z-f.z));
  if(edge<=0)return 0;
  const fade=Math.min(1,edge/2.5);
  return (fieldRowProfile(f,x,z)-.5)*.11*fade*fade;
}
export function furrow(f: Field, x:number, z:number) {
  const p = f.vertical ? x : z;
  return ((Math.floor(p) % 4) + 4) % 4 < 2;
}

export const vegetationLimits = { tree: 34, treeLow: 14, blades: 5500, bladesLow: 1800 } as const;

export function treeParts(seed: number, x:number, z:number, pine: boolean, wet: boolean, low: boolean): Block[] {
  const r = (i:number) => sample(seed,x,z,i);
  const height = pine ? 4.7 + r(0)*2.65 : wet ? 3.2+r(0)*1.5 : 3.8+r(0)*2.3;
  const spread = pine ? .95 + r(1)*.52 : 1.12 + r(1)*.66;
  const axis = r(2)*Math.PI*2;
  const palette = pine
    ? [0x193b37,0x296052,0x4d7554,0x678562]
    : wet ? [0x3e5741,0x617b48,0x82934e,0x9aa85c]
      : r(3)>.56 ? [0x824029,0xa8532d,0xc9793c,0xe29b59] : [0x685b36,0x92763f,0xb79650,0xd3aa63];
  const parts: Block[] = [];
  const push = (...b:Block) => parts.push(b);
  const trunk = pine ? 0x654738 : wet ? 0x746e51 : 0xb5a98e;
  push(0,height*.31,0,.26,height*.62,.3,trunk,axis);
  const tiers = pine ? (low?4:6) : (low?3:4);
  for (let tier=0;tier<tiers;tier++) {
    const t=tier/tiers, y=height*(.45+t*.56);
    const width=spread*(pine ? 1.18-.89*t : .69+.44*Math.sin(t*Math.PI));
    push(Math.cos(axis)*.15*t,y,Math.sin(axis)*.15*t,width*1.72,height/(tiers+2),width*1.55,
      palette[Math.min(3,Math.floor(t*4))],axis+t*.9);
    const lobe=low?2:pine?3:5;
    for(let i=0;i<lobe;i++) {
      const n=10+tier*lobe+i, angle=axis+tier*.82+i*2.39996;
      const d=width*(.54+r(n)*.37), s=width*(.42+r(n+31)*.39);
      push(Math.cos(angle)*d,y+(r(n+22)-.5)*height*.14,Math.sin(angle)*d,s*1.23,height*(.09+r(n+58)*.07),s,
        palette[(tier+(i%2))*4>=tiers*4?3:Math.min(3,Math.floor((tier+i%2)*4/tiers))],angle);
    }
  }
  if (!pine&&!low) for(let j=1;j<=4;j++) push(0,height*j*.10,0,.29,.06,.33,0x62584a,axis);
  push(0,height*.99,0,.37,.45,.37,palette[3],axis);
  return parts;
}
export function equipmentParts(kind: Equipment, color:number, low:boolean): Block[] {
  const parts: Block[] = [];
  const b = (...p:Block) => parts.push(p);
  const dark=scaleColor(color,.68), light=scaleColor(color,1.26), glass=0x344a50, tire=0x262724;
  const [w,d]=equipmentFootprint(kind);
  b(0,.27,0,w*.9,.27,d*.91,0x38352e);
  if(kind==="tractor") {
    b(0,.84,.55,1.28,.72,2.52,color); b(0,1.59,-.60,1.53,.92,1.5,glass);
    b(0,2.12,-.60,1.67,.17,1.64,light); b(.61,1.55,.60,.12,1.04,.13,0x40372c);
    b(0,.98,1.8,.85,.53,.12,dark);
  } else if(kind==="combine") {
    b(0,1.23,-.33,2.1,1.2,3.8,color); b(-.56,2.16,1.02,1.07,.95,1.24,glass);
    b(-.56,2.67,1.02,1.12,.18,1.3,light); b(1.09,1.9,-.35,.2,.24,2.85,dark);
    b(0,.5,2.1,w,.34,.65,0x806039); b(0,.91,2.28,w*.94,.12,.19,dark);
    if(!low) for(let i=-3;i<=3;i++) b(i*.5,.53,2.38,.13,.3,.38,0xc7a662);
  } else if (kind==="wreck") {
    b(0,.68,0,1.97,.59,3.82,dark); b(0,1.04,-.48,1.7,.32,1.56,0x53463a);
    b(-.65,.85,1.36,.70,.41,1.02,color,.14);
    b(.56,.92,1.23,.72,.24,1.01,0x6a4835,-.22);
    b(.05,1.21,-.57,1.44,.14,1.29,0x494138,.13);
    b(-.94,.76,-1.14,.11,.44,.49,0x9a6246);
  } else if(kind==="military-truck") {
    b(0,.93,0,2.43,.68,5.51,dark);
    b(0,1.59,1.72,2.13,1.25,1.64,color); b(0,1.86,2.53,1.78,.53,.06,glass);
    b(0,2.3,1.72,2.23,.15,1.78,light);
    b(0,1.55,-.84,2.35,.83,3.03,color);
    b(0,2.10,-.84,2.28,.37,2.94,dark);
    if(!low) for(let i=0;i<4;i++) b(0,2.3,-2+i*.74,2.3,.07,.07,light);
  } else {
    b(0,.74,0,2.95,.68,4.52,dark); b(0,1.21,0,2.49,.62,3.36,color);
    b(-.26,1.62,-.52,1.35,.18,1.69,light);
    b(.35,1.65,.85,.58,.13,.71,0x383831,.24);
    for(const side of [-1,1]) {
      b(side*1.25,.42,0,.52,.57,4.7,tire);
      if(!low) for(let i=-3;i<=3;i++) b(side*1.47,.43,i*.56,.09,.38,.39,0x4d4a3e);
    }
    return parts;
  }
  const axles=kind==="military-truck"?[-2,-1.05,1.85]:[-d*.31,d*.3];
  for(const z of axles) for(const side of [-1,1]) {
    const radius=kind==="tractor"&&z<0?.65:kind==="combine"?.52:.4;
    if(kind==="wreck"&&z>0&&side<0) continue;
    b(side*w*.45,radius,z,.34,radius*1.7,radius*1.81,tire);
    if(!low) b(side*w*.49,radius,z,.17,radius*.92,radius*.92,0x746d54);
  }
  if(kind!=="wreck") for(const side of [-1,1]) b(side*w*.29,.94,d*.47,.24,.14,.08,0xbca77c);
  return parts;
}
