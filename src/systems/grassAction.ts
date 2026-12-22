import { world as w } from "../engine/state";
import { atBuilding,cell,excavated,terrain } from "../engine/region";
import { landscape } from "../engine/landscape";
import { chunks,collected } from "../engine/world";
import { arable,fieldAt,seedKey } from "../engine/scenery";
import { refreshGrass } from "../engine/plantLayer";
import type { Chunk } from "../engine/types";
import { habitat } from "../engine/biomes";
import { grassMark,markGrass } from "../engine/grassMarks";
import { notify } from "./hud";
import { save } from "./save";
const waiting=new Set<Chunk>();
let touched="",lastRefresh=-10,flatQueue:string[]=[];
const chunkAt=(x:number,z:number)=>chunks.get(Math.floor(x/32)+","+Math.floor(z/32));
function hasGrass(x:number,z:number){
  const t=terrain(x,z),kind=habitat(t);
  return t.edge>=.35&&(!t.surface||t.surface==="park")&&t.road>=4.6&&kind!=="snow"&&kind!=="rock"&&
    !atBuilding({x,z},.45)&&!excavated.has(cell(x,z));
}
export function trampleGrass(dx:number,dz:number){
  if(w.player.car||w.floor!==1||w.lift||Math.hypot(dx,dz)<.012)return;
  const {x,z}=w.player,k=cell(x,z),id=w.seed+":"+k;
  if(id===touched)return;
  touched=id;
  const t=terrain(x,z);
  if(!hasGrass(x,z)||(arable(t)&&fieldAt(seedKey(w.seed),x,z)))return;
  const c=chunkAt(x,z);
  if(c&&markGrass(collected,k,"flat")) {
    waiting.add(c);
    // Flat grass regrows on very long journeys. Scorch marks and collected
    // items do not age out. The queue is built once, including loaded marks.
    if(!flatQueue.length)flatQueue=[...collected].filter(id=>id.startsWith("grass-flat:"));
    else flatQueue.push("grass-flat:"+k);
    if(flatQueue.length>12000)collected.delete(flatQueue.shift()!);
  }
}
export function flushTrampledGrass(){
  if(!waiting.size||w.elapsed>=lastRefresh&&w.elapsed-lastRefresh<.26)return;
  lastRefresh=w.elapsed;
  for(const c of waiting)if(chunks.get(c.key)===c)refreshGrass(c);
  waiting.clear();
}
export function igniteGrass(){
  const p=w.player;
  if(p.car||w.floor!==1||w.lift)return notify("Подойдите к траве пешком");
  if([1,2,4].includes(w.weatherIndex))return notify("Здесь трава слишком мокрая");
  if(w.fires.filter(f=>f.brush&&f.until>w.elapsed).length>=2)return notify("Дождитесь, пока огонь погаснет");
  if(!w.supplies.wood)return notify("Нужна 1 единица дерева");
  const x=Math.floor(p.x+Math.sin(p.angle)*2.4)+.5,z=Math.floor(p.z+Math.cos(p.angle)*2.4)+.5;
  if(!hasGrass(x,z)||atBuilding({x,z},1.6)||grassMark(collected,cell(x,z))==="ash")
    return notify("Здесь нет травы для поджога");
  if(!scorchGrass(x,z,1.5))return;
  w.supplies.wood--;w.fires.push({x,z,until:w.elapsed+9,brush:true});
  notify("Трава горит · огонь погаснет сам");save();
}
// One bounded material update per chunk, persisted via existing grass marks.
export function scorchGrass(x:number,z:number,radius:number){
  const touchedChunks=new Set<Chunk>();
  const r=Math.ceil(radius);
  for(let dx=-r;dx<=r;dx++)for(let dz=-r;dz<=r;dz++){
    const px=Math.floor(x)+.5+dx,pz=Math.floor(z)+.5+dz,c=chunkAt(px,pz);
    if(Math.hypot(px-x,pz-z)>radius+.18*Math.sin(px*13+pz*7))continue;
    if(c&&hasGrass(px,pz)&&markGrass(collected,cell(px,pz),"ash"))touchedChunks.add(c);
  }
  for(const c of touchedChunks){landscape(c);c.dirty=true;}
  return touchedChunks.size>0;
}
