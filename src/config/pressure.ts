import { sample } from "../engine/scenery";
import type { Habitat } from "../engine/biomes";
export const pressureCell=56;
export const pressureLocalLimit=24;
export type Pressure="quiet"|"roaming"|"dense"|"hotspot";
export const pressureLabel:Record<Pressure,string>={quiet:"МАЛО",roaming:"НЕСКОЛЬКО",dense:"МНОГО",hotspot:"ОЧАГ"};
export function pressureBand(seed:number,a:number,b:number,biome:Habitat,urban:boolean):Pressure{
  const r=sample(seed,a,b,199);
  const x=r+(urban?.21:0)+(biome==="marsh"?-.08:biome==="snow"?-.22:0);
  return x>.95?"hotspot":x>.69?"dense":x>.33?"roaming":"quiet";
}
export function pressureCount(band:Pressure,r:number){
  const [min,max]=({quiet:[0,2],roaming:[3,5],dense:[6,9],hotspot:[12,17]})[band];
  return min+Math.floor(Math.min(.999999,Math.max(0,r))*(max-min+1));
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
