import { residentKnown } from "./entityStream";
import { world as w } from "../engine/state";
import { villageAround } from "../engine/region";
import { generatedCars } from "../engine/world";
import { sample, seedKey } from "../engine/scenery";
import { dist } from "../engine/math";
import { notify } from "./hud";
import { save } from "./save";
import { tendedFire } from "./encounterCamps";

export function approachVillageCamp(){
  if(w.player.car||w.floor!==1||w.lift)return;
  const v=villageAround(w.player);
  if(!v||dist(w.player,v.camp)>20)return;
  const k="village-camp:"+v.id;
  if(generatedCars.has(k)){
    for(const s of w.people){
      const post=s.station??s;
      if(s.camp&&!s.dwelling&&dist(post,v.camp)<4)s.dwelling={...v.camp,id:k,kind:"hearth",seated:true};
    }
    if(w.people.some(s=>s.dwelling?.id===k&&s.hp>0))tendedFire(v.camp);
    return;
  }
  generatedCars.add(k);
  for(let i=0;i<3;i++){
    let id=4_000_000_100+Math.floor(sample(seedKey(w.seed),v.camp.x,v.camp.z,811+i)*2_000_000_000);
    while(residentKnown(id))id++;
    const p={x:v.camp.x+(i===2?.35:i===1?2:-2),z:v.camp.z+(i===2?-3.2:.6)};
    w.people.push({...p,id,camp:true,station:{...p,floor:1},
      dwelling:{...v.camp,id:k,kind:"hearth",seated:i<2},
      angle:Math.atan2(v.camp.x-p.x,v.camp.z-p.z),
      hp:100,step:0,follow:false,hostile:false,cooldown:0});
  }
  tendedFire(v.camp);
  notify(v.name.toUpperCase()+" · У КОСТРА ЕСТЬ ЛЮДИ");
  save();
}
