import { episodeActive } from "../config/episode";
import { insideCamp } from "./episode";
import { world as w } from "../engine/state";
import { blocked, terrain, atBuilding, villageAround } from "../engine/region";
import { habitat } from "../engine/biomes";
import { chunks, generatedCars } from "../engine/world";
import { obstacleAt } from "../engine/collision";
import { dist } from "../engine/math";
import { sample, seedKey } from "../engine/scenery";
import { pressureBand,pressureCell,pressureCount } from "../config/pressure";
import { balance } from "../config/balance";
import type { Point } from "../engine/types";

const limit = balance.maxInfected;
const cached = new Map<string,ReturnType<typeof pressureBand>>();
const location=(p:Point)=>({a:Math.floor(p.x/pressureCell),b:Math.floor(p.z/pressureCell)});
export function dangerAt(p:Point){
  const {a,b}=location(p), seed=seedKey(w.seed);
  const key=w.seed+"|"+a+":"+b, old=cached.get(key);
  if(old)return old;
  const center={x:(a+.5)*pressureCell,z:(b+.5)*pressureCell};
  const biome=habitat(terrain(center.x,center.z));
  const estate=atBuilding(center,13);
  const band=pressureBand(seed,a,b,biome,!!estate&&!estate.village);
  if(cached.size>=256)cached.delete(cached.keys().next().value!);
  cached.set(key,band);
  return band;
}
// Zones are stamped once. Streaming existing bodies does not repopulate them.
export function discoverZone(){
  if(episodeActive(w.episode)&&(w.episode!.step<5||insideCamp(w.player)))return;
  const p=w.player;
  if(w.floor!==1||w.lift||atBuilding(p))return;
  const camp=villageAround(p);
  if(camp&&dist(camp.camp,p)<19)return;
  const {a,b}=location(p);
  const token="pressure:"+a+":"+b, seed=seedKey(w.seed);
  if(generatedCars.has(token)||w.zombies.filter(z=>z.hp>0).length>=limit) return;
  generatedCars.add(token);
  const band=dangerAt(p);
  let remaining=Math.min(pressureCount(band,sample(seed,a,b,155)),limit-w.zombies.filter(z=>z.hp>0).length);
  for(let n=0;n<75&&remaining>0;n++){
    const x=a*pressureCell+1+sample(seed,a,b,200+n*3)*(pressureCell-2);
    const z=b*pressureCell+1+sample(seed,a,b,201+n*3)*(pressureCell-2);
    const target={x,z}, v=villageAround(target), distance=dist(target,p);
    if(distance<18||distance>43||(v&&dist(v.camp,target)<19)||
      !chunks.has(Math.floor(x/32)+","+Math.floor(z/32))||
      blocked(x,z)||obstacleAt(x,z,.58,1)||atBuilding(target)||
      w.zombies.some(z=>dist(z,target)<1.9))continue;
    const r=sample(seed,a,b,202+n*3);
    const heavy=band==="hotspot"&&r>.91, runner=(band==="dense"||band==="hotspot")&&r<.28;
    w.zombies.push({x,z,settled:true,angle:r*6.28,step:r*4,
      hp:heavy?140:runner?48:68,type:heavy?"tank":runner?"runner":"normal",
      speed:heavy?1.12:runner?3.5:1.55+r*.63,radius:heavy?.60:.40,attack:.75,
      kx:0,kz:0,flash:0,dead:false});
    remaining--;
  }
}
