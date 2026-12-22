import {sample,seedKey} from "../engine/scenery";
import type {Point} from "../engine/types";

export const animalCell=40, animalRadius=58, animalLimit=26, dogLimit=7;
export type WildlifeKind="dog"|"bird";
export type WildlifeSpawn=Point&{animalId:string;kind:WildlifeKind;infected:boolean;variant:number};
export type PetDog=Point&{name:string;angle:number;step:number;hp:number;waiting:boolean};
export const dogHealth=62,birdHealth=22;

export function planWildlife(seed:string,cx:number,cz:number,hazard:boolean,
    habitat:(p:Point,kind:WildlifeKind)=>boolean):WildlifeSpawn[]{
  const salt=seedKey(seed), out:WildlifeSpawn[]=[];
  for(const [kind,count] of [["dog",1],["bird",3]] as const){
    const roll=sample(salt,cx,cz,kind==="dog"?2301:2302);
    if(roll>(kind==="dog"?.67:.85))continue;
    let base:Point|undefined;
    for(let i=0;i<5;i++){
      const point={x:(cx+.09+.82*sample(salt,cx,cz,2311+i*3+count))*animalCell,
                   z:(cz+.09+.82*sample(salt,cx,cz,2312+i*3+count))*animalCell};
      if(habitat(point,kind)){base=point;break;}
    }
    if(!base)continue;
    // Keep an ordinary dog/familiar city flock in the opening; disease becomes possible after the crash.
    const sick=hazard&&sample(salt,cx,cz,2330+count)<(kind==="dog"?.46:.39);
    const n=kind==="dog"?1:2+Number(sample(salt,cx,cz,2352)>.4&&!sick);
    for(let index=0;index<n;index++)out.push({
      x:base.x+(index===0?0:index===1?2.1:-2.3), z:base.z+(index===0?0:1.55),
      kind,infected:sick&&index===0,animalId:"wildlife:"+kind+":"+cx+":"+cz+":"+index,
      variant:Math.floor(sample(salt,cx,cz,2370+count+index)*6)
    });
  }
  return out;
}
