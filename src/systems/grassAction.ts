import { peaceful } from "../config/episode";
import { reclaimCity } from "../engine/urbanDecay";
import { brushInterval, brushLife, frontier, type BrushCell } from "../config/brushSpread";
import { world as w } from "../engine/state";
import { atBuilding,campClearing,cell,excavated,terrain,townDistrictAt } from "../engine/region";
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
  if(t.surface&&t.surface!=="park"){
    const id=townDistrictAt(x,z)?.identity;
    const centerX=Math.floor(x)+.5,centerZ=Math.floor(z)+.5;
    return !!id&&!peaceful(w.episode)&&!t.campPath&&!campClearing(x,z)&&
      !atBuilding({x:centerX,z:centerZ},1.15)&&!excavated.has(cell(x,z))&&
      reclaimCity(seedKey(w.seed),id,terrain(centerX,centerZ),centerX,centerZ)>.13;
  }
  return t.edge>=.35&&!t.campPath&&(!t.surface||t.surface==="park")&&t.road>=4.6&&kind!=="snow"&&kind!=="rock"&&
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
  const f={x,z,until:w.elapsed+brushLife+.5,brush:true,cells:[],nextSpread:w.elapsed+brushInterval};
  if(!startBrush(f))return;
  w.supplies.wood--;w.fires.push(f);
  notify("Трава горит · огонь распространяется");save();
}
type Brush=typeof w.fires[number];
const available=(x:number,z:number)=>!!chunkAt(x,z)&&hasGrass(x,z)&&grassMark(collected,cell(x,z))!=="ash";
function paintCells(cells:readonly BrushCell[]){
  const touchedChunks=new Set<Chunk>();
  for(const {x,z} of cells){
    const c=chunkAt(x,z);
    if(c&&hasGrass(x,z)&&markGrass(collected,cell(x,z),"ash"))touchedChunks.add(c);
  }
  for(const c of touchedChunks){landscape(c);c.dirty=true;}
  return touchedChunks.size>0;
}
export function startBrush(f:Brush){
  const x=Math.floor(f.x)+.5,z=Math.floor(f.z)+.5;
  const initial:BrushCell[]=[];
  // A single ignition (or its immediate grassy neighbors if on pavement).
  for(const [dx,dz] of [[0,0],[1,0],[0,1],[-1,0],[0,-1]]){
    if(available(x+dx,z+dz)){initial.push({x:x+dx,z:z+dz,born:w.elapsed});break;}
  }
  f.cells=initial;
  f.nextSpread=w.elapsed+brushInterval;
  if(initial.length) {
    f.until=w.elapsed+brushLife+.5;
    paintCells(initial);
  }
  return initial.length>0;
}
let lastBurnSave=-Infinity;
export function updateBrushes(){
  let changed=false;
  for(const f of w.fires){
    if(!f.brush||!f.cells?.length||f.until<=w.elapsed||w.elapsed<(f.nextSpread??0))continue;
    f.nextSpread=w.elapsed+brushInterval;
    const wave=frontier(f.cells,available,w.elapsed);
    if(!wave.length)continue;
    paintCells(wave);
    f.cells.push(...wave);
    f.until=w.elapsed+brushLife+.5;
    changed=true;
  }
  if(changed&&(w.elapsed<lastBurnSave||w.elapsed-lastBurnSave>=2)){
    lastBurnSave=w.elapsed;save();
  }
}
