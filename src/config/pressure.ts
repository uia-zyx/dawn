import { sample } from "../engine/scenery";
import type { Habitat } from "../engine/biomes";
export const pressureCell=56;
export const pressureLocalLimit=14;
export type Pressure="quiet"|"roaming"|"dense"|"hotspot";
export const pressureLabel:Record<Pressure,string>={quiet:"МАЛО",roaming:"НЕСКОЛЬКО",dense:"МНОГО",hotspot:"ОЧАГ"};
type Range=readonly [number,number];
type Profile={thresholds:readonly [number,number,number],counts:Record<Pressure,Range>,cap:number};
const profiles={
  town:{thresholds:[.36,.73,.96],counts:{quiet:[0,1],roaming:[2,4],dense:[5,7],hotspot:[9,12]},cap:14},
  open:{thresholds:[.45,.80,.98],counts:{quiet:[0,1],roaming:[2,3],dense:[4,6],hotspot:[8,10]},cap:12},
  forest:{thresholds:[.78,.95,.995],counts:{quiet:[0,0],roaming:[1,1],dense:[2,3],hotspot:[4,5]},cap:6},
  marsh:{thresholds:[.58,.86,.99],counts:{quiet:[0,1],roaming:[1,2],dense:[3,4],hotspot:[5,7]},cap:9},
  shore:{thresholds:[.53,.84,.99],counts:{quiet:[0,1],roaming:[1,2],dense:[3,4],hotspot:[5,7]},cap:9},
  rock:{thresholds:[.64,.90,.995],counts:{quiet:[0,0],roaming:[1,1],dense:[2,3],hotspot:[4,5]},cap:7},
  snow:{thresholds:[.74,.94,.995],counts:{quiet:[0,0],roaming:[1,1],dense:[2,3],hotspot:[4,5]},cap:6},
} as const satisfies Record<Habitat|"town",Profile>;
const profile=(biome:Habitat,urban:boolean):Profile=>profiles[urban?"town":biome];
/** Ambient cohorts are finite and sparse. The urban preference applies only
 * to developed ground/estates, not an entire district's wooded outskirts. */
export function pressureBand(seed:number,a:number,b:number,biome:Habitat,urban:boolean):Pressure{
  const [roam,dense,hot]=profile(biome,urban).thresholds;
  const x=sample(seed,a,b,199)+(urban?.16:0);
  return x>hot?"hotspot":x>dense?"dense":x>roam?"roaming":"quiet";
}
export function pressureCount(band:Pressure,r:number,biome:Habitat="open",urban=false){
  const [min,max]=profile(biome,urban).counts[band];
  return min+Math.floor(Math.min(.999999,Math.max(0,r))*(max-min+1));
}
export function pressureCapacity(biome:Habitat,urban=false){return profile(biome,urban).cap;}
// A mixed urban/open cell must not fill adjacent forest with its whole
// larger cohort. Only the first three stable candidate tickets may cross.
export function pressureCandidateAllowed(zoneBiome:Habitat,zoneUrban:boolean,candidate:Habitat,candidateUrban:boolean,slot:number){
  return candidate!=="forest"||candidateUrban||zoneBiome==="forest"&&!zoneUrban||slot<3;
}
/** Persist a count per completed cohort, without tying it to living enemies.
 * A kill or stream-out never frees a ticket. Legacy completion tokens are
 * forward compatible: revisiting them cannot resurrect an already cleared zone.
 */
export function fillPressure(
  records:Set<string>, key:string, desired:number, budget:number, candidates:number,
  place:(slot:number)=>boolean,
){
  if(records.has(key))return 0;
  let spent=0;
  for(let n=0;n<candidates;n++)if(records.has(key+"/"+n))spent++;
  let placed=0;
  for(let n=0;n<candidates&&spent<desired&&placed<budget;n++){
    const slot=key+"/"+n;
    if(records.has(slot)||!place(n))continue;
    records.add(slot);spent++;placed++;
  }
  if(spent>=desired){
    records.add(key);
    for(let n=0;n<candidates;n++)records.delete(key+"/"+n);
  }
  return placed;
}
