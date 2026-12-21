import { dist } from "./math";
import type { Point } from "./types";
import { sample } from "./scenery";
export const sectorSpan=1024;
const names=["Заречье","Липовка","Клинцы","Моховое","Ильинка","Тихоновка","Каменка","Еловая"];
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
      if(ok(p,7)&&houses.every(h=>dist(h,p)>12))houses.push(p);
    }
    if(houses.length>=3)return {id,name:names[Math.floor(sample(seed,a,b,350)*names.length)],camp,houses};
  }
}
