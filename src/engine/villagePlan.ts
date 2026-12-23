import { settlementName } from "./settlementNames";
import type { Point } from "./types";
import { sample } from "./scenery";
export const sectorSpan=1024;
/** Village homes are 11m square; an axis-aligned 2m lane is needed
 * between their walls, not merely a centre-to-centre circular gap. */
export const villageHouseClearance=(a:Point,b:Point)=>Math.max(Math.abs(a.x-b.x),Math.abs(a.z-b.z))>=13;
export type Village={ id:string; name:string; camp:Point; houses:Point[]; };
export function planVillage(seed:number,a:number,b:number,hub:Point,ok:(p:Point,r:number)=>boolean):Village|undefined{
  const id=a+","+b;
  const phase=sample(seed,a,b,290)*Math.PI*2;
  for(let turn=0;turn<8;turn++){
    const angle=phase+turn*Math.PI/4,d=265+sample(seed,a,b,300+turn)*100;
    const camp={x:Math.floor(hub.x+Math.cos(angle)*d)+.5,z:Math.floor(hub.z+Math.sin(angle)*d)+.5};
    if(Math.abs(camp.x-a*sectorSpan)>445||Math.abs(camp.z-b*sectorSpan)>445||!ok(camp,6))continue;
    const houses:Point[]=[];
    for(let i=0;i<6;i++) {
      const t=angle+i*Math.PI/3+sample(seed,a,b,i+321)*.30;
      const r=14+sample(seed,a,b,i+328)*7;
      const p={x:Math.floor(camp.x+Math.cos(t)*r)+.5,z:Math.floor(camp.z+Math.sin(t)*r)+.5};
      if(ok(p,7)&&houses.every(h=>villageHouseClearance(h,p)))houses.push(p);
    }
    if(houses.length>=3)return {id,name:settlementName(seed,a,b,"village"),camp,houses};
  }
}
