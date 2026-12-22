import { sample } from "./scenery";
import type { Point } from "./types";

export type CompoundKind = "shelter" | "factory";
export type Compound = Point & { compound: CompoundKind; radius: number };
type Fixture = Point & { type: string; w: number; d: number; color: number; h: number };
type Room = { x: number; z: number; w: number; d: number; role: string; tint: number };
export const compoundNames = {
  shelter: "Убежище «Горизонт»",
  factory: "Завод «Северный привод»",
};
const bins = (v:number)=>Math.floor(v/32);

export function placeCompound(seed:number,a:number,b:number,hub:Point,clear:(p:Point,r:number)=>boolean):Compound|undefined {
  const ring=Math.max(Math.abs(a),Math.abs(b));
  if(ring<2)return;
  const roll=sample(seed,a,b,20301);
  const marker=a===2&&b===1||a===-2&&Math.abs(b)===1||a===-3&&b===0;
  if(!marker&&roll>=.08)return;
  const compound:CompoundKind=marker?(a===2?"shelter":"factory"):roll<.043?"shelter":"factory";
  const radius=compound==="shelter"?34:48;
  for(let i=0;i<(marker?196:84);i++){
    const angle=sample(seed,a*47+i,b,20302)*Math.PI*2;
    const dist=268+sample(seed,a,b*29+i,20303)*191;
    const p={x:Math.floor(hub.x+Math.cos(angle)*dist)+.5,z:Math.floor(hub.z+Math.sin(angle)*dist)+.5};
    if(Math.max(Math.abs(p.x-a*1024),Math.abs(p.z-b*1024))<=438&&clear(p,radius))return {...p,compound,radius};
  }
}

const shelters:Room[]=[
  {x:-15,z:12,w:18,d:14,role:"med",tint:0x9ca49a},
  {x:15,z:12,w:18,d:14,role:"bunks",tint:0x75796b},
  {x:-15,z:-3,w:18,d:14,role:"supply",tint:0x777a64},
  {x:15,z:-3,w:18,d:14,role:"power",tint:0x646e6a},
  {x:-15,z:-18,w:18,d:14,role:"mess",tint:0x9b947c},
  {x:15,z:-18,w:18,d:14,role:"radio",tint:0x798482},
];
const factories:Room[]=[
  {x:-22,z:-18,w:35,d:34,role:"press",tint:0x787874},
  {x:21,z:-20,w:33,d:29,role:"assembly",tint:0x88867a},
  {x:-25,z:18,w:25,d:22,role:"warehouse",tint:0x777774},
  {x:23,z:14,w:25,d:16,role:"workshop",tint:0x9e927c},
  {x:25,z:30,w:16,d:12,role:"office",tint:0x84796a},
];
export const compoundEntry=(c:Compound)=>({x:c.x,z:c.z+(c.compound==="shelter"?28:40)});
export const compoundDiscoveryKey=(c:Point)=>"complex:"+c.x+":"+c.z;
export function compoundFloor(c:Point,kind:CompoundKind,x:number,z:number){
  const u=x-c.x,v=z-c.z;
  if(kind==="shelter"){
    if(Math.abs(u)<=4&&v>=-27&&v<=33)return Math.abs(u)>3.15?0x9b946f:0x726f67;
  } else {
    if(Math.abs(u)<4.4)return Math.abs(u)>3.65?0xaaa074:0x737574;
  }
  for(const room of kind==="shelter"?shelters:factories)
    if(Math.abs(u-room.x)<=room.w/2&&Math.abs(v-room.z)<=room.d/2)return room.tint;
  if(kind==="factory")return Math.max(Math.abs(u),Math.abs(v))<43?0x818076:0x746e5b;
  return Math.abs(u)<26&&Math.abs(v)<27?0x6a6c58:0x64624d;
}

const cache = new WeakMap<Compound,Map<string,Fixture[]>>();
export function compoundFixtures(c:Compound,cx:number,cz:number){
  let grid=cache.get(c);
  if(!grid){
    grid=new Map();
    const add=(type:string,x:number,z:number,w:number,d:number,color:number,h:number)=>{
      x+=c.x;z+=c.z;
      const key=bins(x)+","+bins(z),here=grid!.get(key);
      const item={type,x,z,w,d,color,h};
      if(here)here.push(item);else grid!.set(key,[item]);
    };
    const solid=(across:boolean,fixed:number,a:number,b:number,outer=false)=>{
      const count=Math.ceil((b-a)/3.6),size=(b-a)/count;
      for(let i=0;i<count;i++){
        const along=a+(i+.5)*size;
        const h=c.compound==="factory"?(outer?4.8:3.3):(outer?2.9:2.55);
        const tone=c.compound==="shelter"?(outer?0x686b56:0x848279):(outer?0x796354:0x81796a);
        add("compoundWall",across?along:fixed,across?fixed:along,across?size:.42,across?.42:size,tone,h);
      }
    };
    // Two open entrances, front and rear. Rooms connect to a continuous
    // main aisle or the exterior loading lanes; no locked critical path.
    const wrap=(r:Room,doorOnX:number,doorOnZ=0,gap=3.6)=>{
      const l=r.x-r.w/2,rr=r.x+r.w/2,top=r.z-r.d/2,btm=r.z+r.d/2;
      for(const side of [-1,1]){
        const row=side<0?top:btm,col=side<0?l:rr;
        if(side===doorOnZ){
          solid(true,row,l,r.x-gap/2,true);solid(true,row,r.x+gap/2,rr,true);
        }else solid(true,row,l,rr,true);
        if(side===doorOnX){
          solid(false,col,top,r.z-gap/2);solid(false,col,r.z+gap/2,btm);
        }else solid(false,col,top,btm);
      }
    };
    if(c.compound==="shelter"){
      for(const r of shelters)wrap(r,-Math.sign(r.x),0,3.8);
      for(const z of [-29,28]){
        solid(true,z,-11,-3.3,true);solid(true,z,3.3,11,true);
        add("infraBoard",-4.3,z-.8,1.35,.25,0x806e53,1.6);
      }
      for(const z of [-22,-12,-2,8,17,25])for(const x of [-4.3,4.3])
        add("parkLamp",x,z,.17,.17,0x626e64,2.4);
      for(const z of [8,14,17])add("bed",-18,z,2,3,0xaaae9d,1.1);
      add("medicalCabinet",-21,10,1.34,.62,0xaaa693,1.6);
      add("documentDesk",-12,16,2,1.2,0xa6a38f,1.08);
      for(const z of [8,14,17])for(const x of [13,20])add("bed",x,z,2,3,0x7d846f,1.1);
      for(const z of [-7,-2,3])add("supplyShelf",-20,z,2.5,1.18,0x746947,1.95);
      for(const z of [-7,1])add("batteryRack",20,z,2.2,1.2,0x6d775f,1.75);
      add("repairBench",14,-7,2.4,1.25,0x71664d,1.03);
      for(const z of [-23,-18,-13])add("table",-16,z,2.4,1.6,0x817353,1.1);
      for(const z of [-22,-16])add("relayConsole",17,z,2.5,1.3,0x64726c,1.45);
      add("documentDesk",12,-23,2.3,1.1,0x9b917a,1.05);
    }else{
      for(const r of factories)wrap(r,0,1,r.role==="press"||r.role==="assembly"?6.4:4.4);
      for(const x of [-30,-21,-12])for(const z of [-29,-22,-14])
        add("factoryPress",x,z,3.2,3.4,0x4e6965,3.6);
      for(const x of [13,20,27])for(const z of [-28,-20,-12])
        add("factoryLine",x,z,2.1,5.3,0x776b50,1.25);
      for(const x of [-31,-24,-17])for(const z of [12,16,20])
        add("supplyShelf",x,z,2.4,1.25,0x777055,1.9);
      for(const x of [15,30])for(const z of [9,16])
        add("repairBench",x,z,2.4,1.1,0x7f725c,1.1);
      add("documentDesk",20,29,2.5,1.4,0x9c917f,1.1);
      add("cabinet",29,26,1.35,.56,0x8d8073,1.6);
      for(const x of [-29,-20])add("factoryStack",x,-41,2.6,2.6,0x874934,13.2);
      for(const x of [33,40])add("tank",x,-39,2,2,0x7d785d,2);
      for(const x of [-29,-20,-11,11,30,39])add("lamp",x,38,.22,.22,0x666456,4.4);
      for(const x of [-25,-20,-15,14,19])add("crate",x,33,1.3,1.3,0x78643e,1);
      for(const x of [-5.8,5.8])add("infraBoard",x,40,1.38,.26,0x74694e,1.6);
    }
    cache.set(c,grid);
  }
  return grid.get(cx+","+cz)??[];
}
