import {keys as driveKeys} from "./input";
import { growVegetationClock, RecoveryQueue, recoverySpan, type RecoveryMark } from "../config/vegetationRecovery";
import { peaceful } from "../config/episode";
import { reclaimCity } from "../engine/urbanDecay";
import { brushInterval, brushLife, brushSoaked, stepBrush, type BrushCell } from "../config/brushSpread";
import { world as w } from "../engine/state";
import { atBuilding,campClearing,cell,excavated,expandAround,pinBrushRegions,terrain,townDistrictAt } from "../engine/region";
import { landscape } from "../engine/landscape";
import { chunks,collected } from "../engine/world";
import { arable,fieldAt,seedKey } from "../engine/scenery";
import { refreshGrass } from "../engine/plantLayer";
import type { Chunk } from "../engine/types";
import { habitat } from "../engine/biomes";
import { grassMark,markGrass, type GrassMark } from "../engine/grassMarks";
import { notify } from "./hud";
import { save } from "./save";
const waiting=new Set<Chunk>(), grounds=new Set<Chunk>();
const recovery=new RecoveryQueue();
const warmedRegions=new WeakSet<object>();
let touched="",lastRefresh=-10,ageAt=NaN,ageSeed="";
export const grassRecoveryRecords=()=>recovery.records();

function markRecovered(k:string,kind:GrassMark,due=w.vegetationClock+recoverySpan[kind]){
  if(!markGrass(collected,k,kind))return false;
  recovery.put(k,kind,due);return true;
}
export function restoreGrassRecovery(clock:number,records:readonly RecoveryMark[]){
  w.vegetationClock=clock; ageAt=NaN;ageSeed=w.seed;touched="";
  waiting.clear();grounds.clear();recovery.clear();
  for(const [k,kind,due] of records)
    if(grassMark(collected,k)===kind)recovery.put(k,kind,due);
  // Healthy older saves had un-timestamped grass markers. Keep them visible
  // on load, then let them recover instead of displaying permanent damage.
  for(const entry of collected){
    const kind=entry.startsWith("grass-flat:")?"flat":entry.startsWith("grass-ash:")?"ash":undefined;
    if(!kind)continue;
    const k=entry.slice(kind==="flat"?11:10);
    if(!recovery.has(k)&&grassMark(collected,k)===kind)recovery.put(k,kind,clock+recoverySpan[kind]);
  }
}
function grow(){
  if(ageSeed!==w.seed||w.elapsed<ageAt)restoreGrassRecovery(0,[]);
  const dt=Number.isFinite(ageAt)?Math.max(0,w.elapsed-ageAt):0;
  ageAt=w.elapsed;
  w.vegetationClock=growVegetationClock(w.vegetationClock,dt,w.weatherIndex,w.air);
  recovery.expire(w.vegetationClock,16,(k,kind)=>{
    if(!collected.delete("grass-"+kind+":"+k))return;
    if(kind==="ash")markRecovered(k,"flat",w.vegetationClock+recoverySpan.flat*.65);
    const [x,z]=k.split(",").map(Number),c=chunkAt(x,z);
    if(kind==="ash")dirtyAshGround(x,z);else if(c)waiting.add(c);
  });
}
const chunkAt=(x:number,z:number)=>chunks.get(Math.floor(x/32)+","+Math.floor(z/32));
function dirtyAshGround(x:number,z:number){
  // The shared terrain vertex mask touches the four corners of the cell;
  // refresh both owner chunks at a streamed seam.
  const i=Math.floor(x),j=Math.floor(z);
  for(const dx of [-.01,1.01])for(const dz of [-.01,1.01]){
    const c=chunkAt(i+dx,j+dz);if(c)grounds.add(c);
  }
}
function hasGrass(x:number,z:number,t=terrain(x,z)){
  const kind=habitat(t);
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
  if(!hasGrass(x,z,t)||(arable(t)&&fieldAt(seedKey(w.seed),x,z)))return;
  const c=chunkAt(x,z);
  if(c&&markRecovered(k,"flat"))waiting.add(c);
}
export function flushTrampledGrass(){
  if(w.player.car&&(Math.hypot(w.player.car.vx,w.player.car.vz)>.85||driveKeys.KeyW||driveKeys.KeyS))return;
  if((!waiting.size&&!grounds.size)||w.elapsed>=lastRefresh&&w.elapsed-lastRefresh<.35)return;
  lastRefresh=w.elapsed;
  let budget=1;
  for(const c of grounds){
    grounds.delete(c);waiting.delete(c);
    if(chunks.get(c.key)===c){landscape(c);if(--budget<=0)return;}
  }
  for(const c of waiting){
    waiting.delete(c);
    if(chunks.get(c.key)===c){refreshGrass(c);if(--budget<=0)return;}
  }
}
export function igniteGrass(){
  const p=w.player;
  if(p.car||w.floor!==1||w.lift)return notify("Подойдите к траве пешком");
  if(w.weatherIndex===2||brushSoaked(w.front,w.groundWetness))return notify("Здесь трава слишком мокрая");
  if(w.fires.filter(f=>f.brush&&f.until>w.elapsed).length>=2)return notify("Дождитесь, пока огонь погаснет");
  if(!w.supplies.wood)return notify("Нужна 1 единица дерева");
  const x=Math.floor(p.x+Math.sin(p.angle)*2.4)+.5,z=Math.floor(p.z+Math.cos(p.angle)*2.4)+.5;
  if(!hasGrass(x,z)||atBuilding({x,z},1.6)||grassMark(collected,cell(x,z))==="ash")
    return notify("Здесь нет травы для поджога");
  const f={x,z,until:w.elapsed+brushLife+.5,brush:true,cells:[],nextSpread:w.elapsed+brushInterval};
  if(!startBrush(f))return notify("Влага или покрытие останавливают огонь");
  w.supplies.wood--;w.fires.push(f);
  notify("Трава горит · огонь распространяется");save();
}
type Brush=typeof w.fires[number];
function available(x:number,z:number){
  const t=terrain(x,z);
  if(t.wet&&(t.edge<4||w.groundWetness>.42)||t.edge<.35||t.campPath||t.road<4.6&&!t.surface||
     t.surface&&["asphalt","sidewalk","crossing","parkPath","plaza","promenade"].includes(t.surface))return false;
  return hasGrass(x,z,t)&&grassMark(collected,cell(x,z))!=="ash";
}
function paintCells(cells:readonly BrushCell[]){
  for(const {x,z} of cells){
    if(!markRecovered(cell(x,z),"ash"))continue;
    dirtyAshGround(x,z);
  }
}
export function startBrush(f:Brush){
  const x=Math.floor(f.x)+.5,z=Math.floor(f.z)+.5;
  const initial:BrushCell[]=[];
  if(!brushSoaked(w.front,w.groundWetness))for(const [dx,dz] of [[0,0],[1,0],[0,1],[-1,0],[0,-1]]){
    if(available(x+dx,z+dz)){initial.push({x:x+dx,z:z+dz,born:w.elapsed});break;}
  }
  f.cells=initial;
  f.nextSpread=w.elapsed+brushInterval;
  f.spreadStarted=w.elapsed;f.spreadBurned=initial.length;
  if(initial.length){
    f.until=w.elapsed+brushLife+.5;
    paintCells(initial);
  }
  return initial.length>0;
}
let lastBurnSave=-Infinity;
export function updateBrushes(){
  grow();
  const active=w.fires.filter(f=>f.brush&&f.cells?.length&&f.until>w.elapsed).slice(0,2);
  pinBrushRegions(active);
  let changed=false;
  for(const f of active){
    if(w.elapsed<(f.nextSpread??0))continue;
    if(!warmedRegions.has(f)){
      // Load deterministic sector metadata once, never a remote render chunk.
      expandAround(f);
      warmedRegions.add(f);
    }
    const field={cells:f.cells!,started:f.spreadStarted??f.cells![0].born,
      burned:f.spreadBurned??f.cells!.length,nextSpread:f.nextSpread??0};
    const wave=stepBrush(f,field,available,w.elapsed,w.front,w.groundWetness);
    f.cells=field.cells;f.spreadStarted=field.started;f.spreadBurned=field.burned;
    f.nextSpread=field.nextSpread;
    if(!field.cells.length)f.until=Math.min(f.until,w.elapsed);
    if(!wave.length)continue;
    paintCells(wave);
    f.until=w.elapsed+brushLife+.5;
    changed=true;
  }
  if(changed&&(w.elapsed<lastBurnSave||w.elapsed-lastBurnSave>=2)){
    lastBurnSave=w.elapsed;save();
  }
}
