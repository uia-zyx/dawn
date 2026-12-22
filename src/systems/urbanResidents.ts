import { cityLifeBudget,createActivityIndex,localCityActivities } from "../engine/cityActivityPlan";
import { peaceBeforeCityRuin } from "../config/cityPopulation";
import { carOverlaps } from "../engine/carFootprint";
import { atBuilding, townDistrictAt, terrain } from "../engine/region";
import { obstacleAt } from "../engine/collision";
import { sample,seedKey } from "../engine/scenery";
import { world as w } from "../engine/state";
import type { Point } from "../engine/types";
import { destroyed,generatedCars } from "../engine/world";
import { ruinKey } from "../engine/region";
import { residentKnown } from "./entityStream";
import { createCar } from "./vehicles";

let cache:ReturnType<typeof townDistrictAt>,plan:ReturnType<typeof createActivityIndex>,last=0,next=0;
const sq=(a:Point,b:Point)=>(a.x-b.x)**2+(a.z-b.z)**2;
const free=(p:Point)=>!obstacleAt(p.x,p.z,.37,1)&&terrain(p.x,p.z).edge>1.4;
const wreckColor=[0x756653,0x646e6e,0x534855,0x666d4a,0x836452];

export function updateUrbanResidents(){
  if(peaceBeforeCityRuin(w.episode)||w.floor!==1||w.lift)return;
  if(w.elapsed<last)next=0;
  last=w.elapsed;
  if(w.elapsed<next)return;
  next=w.elapsed+2.1;
  const player=w.player,d=townDistrictAt(player.x,player.z);
  if(!d||Math.max(Math.abs(d.hub.x-player.x),Math.abs(d.hub.z-player.z))>d.extent+8)return;
  const seed=seedKey(w.seed),budget=cityLifeBudget[d.kind];
  if(d!==cache){cache=d;plan=createActivityIndex(seed,d);}
  const local=localCityActivities(plan,player,61).sort((a,b)=>sq(a,player)-sq(b,player));
  let living=w.people.filter(s=>s.urban&&s.hp>0&&sq(s,player)<80**2).length;
  for(const a of local){
    if(living>=budget.survivors)break;
    if(a.kind==="street"||a.kind==="bench"||sq(a,player)<8**2)continue;
    const token="urban-home:"+d.id+":"+a.id;
    const chance=a.home?.86:a.kind==="transit"?.58:a.kind==="market"?.62:.35;
    if(generatedCars.has(token)||sample(seed,a.x,a.z,7240)>chance)continue;
    const cover=a.home&&atBuilding(a.home), shelter=cover&&!destroyed.has(ruinKey(cover))?a.home:undefined;
    const guard=sample(seed,a.x,a.z,7242)>(shelter?.49:.42);
    const fallback={x:a.x-1,z:a.z+.7};
    const options=guard?[a,fallback,shelter]:[shelter,fallback,a];
    const p=options.find(q=>q&&free(q));
    if(!p||w.people.some(person=>sq(person,p)<1.9**2))continue;
    const spawn=(q:Point,armed:boolean,slot:number)=>{
      let id=8400000000+a.id*2+slot;while(residentKnown(id))id++;
      w.people.push({x:q.x,z:q.z,id,hp:100,step:0,angle:armed?.08:2.6,
        urban:armed?"lookout":"resident",station:{x:q.x,z:q.z,floor:1},follow:false,hostile:false,cooldown:0});
      living++;
    };
    spawn(p,guard,0);
    // Small groups have someone under cover and someone watching the frontage.
    // Leave visibly empty streets between shelters, rather than a whole idle crowd.
    if(living<budget.survivors&&a.kind!=="park"){
      const partner=[shelter, {x:a.x+2.35,z:a.z+.8},{x:a.x-2.6,z:a.z+.8},
        {x:a.x,z:a.z+2.5}].find(q=>q&&sq(q,p)>1.9**2&&free(q)&&
          !w.people.some(person=>sq(person,q)<1.9**2));
      if(partner)spawn(partner,!guard,1);
    }
    generatedCars.add(token);
  }
  let wrecks=w.cars.filter(c=>c.urbanWreck&&sq(c,player)<84**2).length;
  const roads=d.streets.filter(s=>Math.abs(player.x-(s.a.x+s.b.x)*.5)<81&&Math.abs(player.z-(s.a.z+s.b.z)*.5)<81);
  for(const s of roads){
    if(wrecks>=budget.wrecks)break;
    const dx=s.b.x-s.a.x,dz=s.b.z-s.a.z,len=Math.hypot(dx,dz);
    if(len<20||sample(seed,s.a.x+s.b.x,s.a.z+s.b.z,7243)>.50)continue;
    const t=.32+sample(seed,s.a.x,s.b.z,7244)*.36;
    const side=sample(seed,s.b.x,s.a.z,7245)>.5?1:-1;
    const p={x:s.a.x+dx*t+dz/len*side*4.18,z:s.a.z+dz*t-dx/len*side*4.18};
    if(sq(p,player)<12**2||sq(p,player)>60**2)continue;
    const key="urban-wreck:"+d.id+":"+Math.round(p.x)+","+Math.round(p.z);
    if(generatedCars.has(key)||!free(p)||atBuilding(p,1.25)||
       w.cars.some(c=>sq(c,p)<4.8**2||carOverlaps(c,p.x,p.z,1.45)))continue;
    const n=Math.floor(sample(seed,p.x,p.z,7246)*wreckColor.length);
    const c=createCar(p.x,p.z,wreckColor[n],Math.atan2(dx,dz)+side*.13,
      n===2?"van":n===4?"pickup":"sedan");
    c.hp=n%3===0?0:34+n*7;c.fuel=n%3===0?0:4+n*2;
    c.urbanWreck=true;c.mudCoat=.24+n*.13;
    if(c.hp===0){c.exploded=true;c.wreckKind="burned";c.panels={front:.9,rear:.68,left:.35,right:.65};}
    generatedCars.add(key);wrecks++;
  }
}
