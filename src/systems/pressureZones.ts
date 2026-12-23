import { episodeActive } from "../config/episode";
import { insideCamp } from "./episode";
import { world as w } from "../engine/state";
import { blocked, terrain, atBuilding, villageAround } from "../engine/region";
import { habitat,type Habitat } from "../engine/biomes";
import { chunks, generatedCars } from "../engine/world";
import { obstacleAt, vehicleObstacleAt } from "../engine/collision";
import { dist } from "../engine/math";
import { sample, seedKey } from "../engine/scenery";
import { fillPressure,pressureBand,pressureCell,pressureCount,pressureLocalLimit,pressureCapacity,pressureCandidateAllowed,type Pressure } from "../config/pressure";
import type { Point } from "../engine/types";

let lastTime=-1, nextScan=0,lastZone="";
let limitKey="",limitValue=pressureLocalLimit;
type Context={biome:Habitat,urban:boolean};
type Zone=Context&{band:Pressure,count:number,cap:number};
const cached = new Map<string,Zone>();
const location=(p:Point)=>({a:Math.floor(p.x/pressureCell),b:Math.floor(p.z/pressureCell)});
function loadedGround(x:number,z:number){
  const chunk=chunks.get(Math.floor(x/32)+","+Math.floor(z/32));
  return chunk?.groundSamples[(Math.floor(x)-chunk.x0)*32+Math.floor(z)-chunk.z0];
}
function context(t:ReturnType<typeof terrain>):Context{
  const biome=habitat(t);
  // A park or an undeveloped wooded fringe remains a natural habitat even
  // with a town district nearby; the asphalt/building areas are urban.
  return {biome,urban:!!t.urban&&!!t.surface&&t.surface!=="park"};
}
export function pressureZone(p:Point):Zone{
  const {a,b}=location(p), seed=seedKey(w.seed);
  const key=w.seed+"|"+a+":"+b, old=cached.get(key);
  if(old)return old;
  const center={x:(a+.5)*pressureCell,z:(b+.5)*pressureCell};
  const area=context(terrain(center.x,center.z));
  const estate=atBuilding(center,13);
  const urban=area.urban||area.biome!=="forest"&&!!estate&&!estate.village;
  const band=pressureBand(seed,a,b,area.biome,urban);
  const zone={biome:area.biome,urban,band,count:pressureCount(band,sample(seed,a,b,155),area.biome,urban),
    cap:pressureCapacity(area.biome,urban)};
  if(cached.size>=256)cached.delete(cached.keys().next().value!);
  cached.set(key,zone);
  return zone;
}
export function dangerAt(p:Point){return pressureZone(p).band;}
/** Limit new ambient activity, not living enemies. Old saved cohorts and
 * the authored camp/bunker encounters remain intact and can wake normally. */
export function nearbyPressureLimit(p:Point){
  if(episodeActive(w.episode)&&(w.episode!.step<5||insideCamp(p)))return pressureLocalLimit;
  const zone=pressureZone(p),ground=loadedGround(p.x,p.z);
  if(!ground)return zone.cap;
  // Movement stays in the same one-metre ground sample for many frames.
  const key=w.seed+"|"+Math.floor(p.x)+","+Math.floor(p.z);
  if(key===limitKey)return limitValue;
  const actual=context(ground);
  limitValue=actual.urban||atBuilding(p,3)?.compound?pressureLocalLimit:
    Math.min(zone.cap,pressureCapacity(actual.biome,actual.urban));
  limitKey=key;
  return limitValue;
}
// Discover only ahead of the visible player, with partial allocations
// surviving visits and saves. This is placement of a finite cohort, not waves.
export function discoverZone(limit=nearbyPressureLimit(w.player)){
  if(episodeActive(w.episode)&&(w.episode!.step<5||insideCamp(w.player)))return;
  const p=w.player;
  if(w.floor!==1||w.lift)return;
  const {a,b}=location(p),token="pressure:"+a+":"+b, seed=seedKey(w.seed);
  if(generatedCars.has(token))return;
  if(lastTime>w.elapsed||lastZone!==w.seed+token)nextScan=0;
  lastTime=w.elapsed;lastZone=w.seed+token;
  if(w.elapsed<nextScan)return;
  // New placements are paced; no per-frame 112-candidate loop while full.
  nextScan=w.elapsed+1.05;
  if(atBuilding(p))return;
  const camp=villageAround(p);
  if(camp&&dist(camp.camp,p)<19)return;
  const zone=pressureZone(p);
  const slots=Math.min(zone.cap,limit)-w.zombies.reduce((n,z)=>n+Number(z.hp>0),0);
  // Empty cells complete their permanent token immediately, but leave a
  // partial or blocked nonempty cohort intact for later visits.
  if(zone.count>0&&slots<=0)return;
  fillPressure(generatedCars,token,zone.count,Math.min(2,Math.max(0,slots)),112,n=>{
    const x=a*pressureCell+1+sample(seed,a,b,200+n*3)*(pressureCell-2);
    const z=b*pressureCell+1+sample(seed,a,b,201+n*3)*(pressureCell-2);
    const distance=Math.hypot(x-p.x,z-p.z),target={x,z};
    if(distance<24||distance>43)return false;
    const ground=loadedGround(x,z);
    if(!ground)return false;
    const candidate=context(ground);
    if(!pressureCandidateAllowed(zone.biome,zone.urban,candidate.biome,candidate.urban,n)||
      w.zombies.some(e=>dist(e,target)<1.9)||
      blocked(x,z)||obstacleAt(x,z,.58,1)||vehicleObstacleAt(x,z,.58,1)||atBuilding(target))return false;
    const village=villageAround(target);
    if(village&&dist(village.camp,target)<19)return false;
    const r=sample(seed,a,b,202+n*3);
    const heavy=zone.band==="hotspot"&&r>.91, runner=(zone.band==="dense"||zone.band==="hotspot")&&r<.28;
    w.zombies.push({x,z,settled:true,angle:r*6.28,step:r*4,
      hp:heavy?140:runner?48:68,type:heavy?"tank":runner?"runner":"normal",
      speed:heavy?1.12:runner?3.5:1.55+r*.63,radius:heavy?.60:.40,attack:.75,
      kx:0,kz:0,flash:0,dead:false});
    return true;
  });
}
