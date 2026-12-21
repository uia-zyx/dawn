import { sample } from "../engine/scenery";
import type { Habitat } from "../engine/biomes";
export const pressureCell=56;
export type Pressure="quiet"|"roaming"|"dense"|"hotspot";
export const pressureLabel:Record<Pressure,string>={quiet:"МАЛО",roaming:"НЕСКОЛЬКО",dense:"МНОГО",hotspot:"ОЧАГ"};
export function pressureBand(seed:number,a:number,b:number,biome:Habitat,urban:boolean):Pressure{
  const r=sample(seed,a,b,199);
  const x=r+(urban?.21:0)+(biome==="marsh"?-.08:biome==="snow"?-.22:0);
  return x>.95?"hotspot":x>.69?"dense":x>.33?"roaming":"quiet";
}
export function pressureCount(band:Pressure,r:number){
  const [min,max]=({quiet:[0,2],roaming:[2,4],dense:[4,7],hotspot:[7,10]})[band];
  return min+Math.floor(Math.min(.999999,Math.max(0,r))*(max-min+1));
}
