import { world as w } from "../engine/state";
import { villageAround } from "../engine/region";
import { generatedCars } from "../engine/world";
import { sample, seedKey } from "../engine/scenery";
import { dist } from "../engine/math";
import { notify } from "./hud";
import { save } from "./save";
export function approachVillageCamp(){
  if(w.player.car||w.floor!==1||w.lift)return;
  const v=villageAround(w.player);
  if(!v||dist(w.player,v.camp)>13)return;
  const k="village-camp:"+v.id;
  if(generatedCars.has(k))return;
  generatedCars.add(k);
  for(let i=0;i<2;i++){
    let id=4_000_000_100+Math.floor(sample(seedKey(w.seed),v.camp.x,v.camp.z,811+i)*2_000_000_000);
    while(w.people.some(s=>s.id===id))id++;
    w.people.push({id,camp:true,x:v.camp.x+(i?2:-2),z:v.camp.z+.6,angle:(i?1:-1)*1.3,
      hp:100,step:0,follow:false,hostile:false,cooldown:0});
  }
  w.fires.push({...v.camp,until:w.elapsed+300});
  notify(v.name.toUpperCase()+" · У КОСТРА ЕСТЬ ЛЮДИ");
  save();
}
