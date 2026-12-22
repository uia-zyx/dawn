import { residentKnown } from "./entityStream";
import { bandProfile, bandStance } from "../config/bands";
import { angerBand } from "./bands";
import { episodeActive } from "../config/episode";
import { type Encounter, planEncounters } from "../config/encounters";
import { sample, seedKey } from "../engine/scenery";
import { sectorSpan } from "../engine/villagePlan";
import { elevation } from "../engine/region";
import { canPlaceTrailCamp } from "../engine/campPlacement";
import { dynamic } from "../engine/render";
import { generatedCars, collected } from "../engine/world";
import type { Point, Survivor } from "../engine/types";
import { world as w } from "../engine/state";
import { dist } from "../engine/math";
import { obstacleAt } from "../engine/collision";
import { notify } from "./hud";
import { save } from "./save";

const cached = new Map<string,Encounter[]>();
const delivered = new Map<string,number>();
let cacheSeed="";
export function nearbyEncounters(p:Point=w.player) {
  if(episodeActive(w.episode))return [];
  if(cacheSeed!==w.seed){cached.clear();delivered.clear();cacheSeed=w.seed;}
  const a=Math.round(p.x/sectorSpan), b=Math.round(p.z/sectorSpan), values:Encounter[]=[];
  for(let x=a-1;x<=a+1;x++)for(let z=b-1;z<=b+1;z++){
    const id=x+":"+z;
    let sites=cached.get(id);
    if(!sites){sites=planEncounters(w.seed,x,z,canPlaceTrailCamp);cached.set(id,sites);}
    values.push(...sites);
  }
  if(cached.size>36){
    for(const k of cached.keys())if(cached.size>25&&!values.some(v=>v.id.startsWith("trail-camp:"+k+":")))cached.delete(k);
  }
  return values;
}
export function isCampSeated(s:Survivor) {
  return !!s.dwelling?.seated&&!s.hostile&&!s.moving&&(s.flash??0)<=0&&s.hp>0&&!!s.station&&dist(s,s.station)<.48;
}
export function tendedFire(p:Point) {
  const fire=w.fires.find(f=>!f.brush&&dist(f,p)<.65);
  if(fire)fire.until=Math.max(fire.until,w.elapsed+45);
  else w.fires.push({x:p.x,z:p.z,until:w.elapsed+90});
}
function seedCast(site:Encounter) {
  const outlaws=site.kind==="outlaws", patrol=outlaws&&bandProfile(site.id).patrolling;
  const n=outlaws?(patrol?4:3):2+Math.floor(sample(seedKey(w.seed),site.x,site.z,4201)*2);
  const phase=site.compass+1;
  for(let i=0;i<n;i++){
    let id=6_000_000_000+Math.floor(sample(seedKey(w.seed),site.x,site.z,4210+i)*1_000_000_000);
    while(residentKnown(id))id++;
    let seat:Point|undefined;
    for(let j=0;j<7;j++){
      const angle=phase+i*Math.PI*2/n+j*.31, radius=outlaws?(i===0?2.45:patrol?4.05:3.15):i===2?3.15:2.22;
      const p={x:site.x+Math.sin(angle)*radius,z:site.z+Math.cos(angle)*radius};
      if(!obstacleAt(p.x,p.z,.47,1)&&w.people.every(s=>dist(s,p)>.72)){seat=p;break;}
    }
    if(!seat)continue;
    w.people.push({...seat,id,camp:true,station:{...seat,floor:1},
      dwelling:{kind:site.kind==="outlaws"?"outlaws":"hearth",x:site.x,z:site.z,id:site.id,seated:outlaws?false:i<2},
      angle:Math.atan2(site.x-seat.x,site.z-seat.z),hp:100,step:0,follow:false,hostile:false,cooldown:0});
  }
}
function inspect(site:Encounter,d:number) {
  if(d>20)return;
  if(!generatedCars.has(site.id)){
    generatedCars.add(site.id);
    if(site.kind!=="abandoned")seedCast(site);
    notify(site.label.toUpperCase()+" · "+(site.kind==="abandoned"?"никого нет":site.kind==="outlaws"?bandProfile(site.id).name:"у огня есть люди"));
    save();
  }
  const residents=w.people.filter(s=>s.dwelling?.id===site.id&&s.hp>0);
  if(residents.length>0)tendedFire(site);
  if(site.kind!=="outlaws"||!residents.length)return;
  const disposition=bandStance(collected,site.id,residents.some(s=>s.hostile));
  if(disposition==="agreed"||disposition==="hostile")return;
  if(d>5){delivered.delete(site.id);return;}
  if(!delivered.has(site.id)){delivered.set(site.id,w.elapsed+4.5);notify("РАЗБОЙНИКИ · отойдите к дороге или поговорите с часовым");}
  if(d<3.15&&w.elapsed>(delivered.get(site.id)??Infinity)){
    angerBand(site.id);
    save();
  }
}
export function approachTrailCamps(){
  if(episodeActive(w.episode)||w.player.car||w.floor!==1||w.lift)return;
  for(const s of nearbyEncounters()){
    const d=dist(s,w.player);
    if(d<22)inspect(s,d);
    else delivered.delete(s.id);
  }
}
export function nearbyTrailSupplies() {
  if(w.player.car||w.lift||w.floor!==1)return;
  return nearbyEncounters().find(s=>s.kind==="abandoned"
    &&dist(w.player,s)<7&&dist(w.player,campOffset(s,-3.2,2.56))<1.6);
}

function campOffset(s:Encounter,lx:number,lz:number){
  const c=Math.cos(s.compass),d=Math.sin(s.compass);
  return {x:s.x+lx*c+lz*d,z:s.z-lx*d+lz*c};
}

export function drawTrailCamps(){
  for(const s of nearbyEncounters()){
    if(dist(s,w.player)>36)continue;
    const x=s.x,z=s.z;
    const angle=s.compass, c=Math.cos(angle), d=Math.sin(angle);
    const box=(px:number,h:number,pz:number,a:number,y:number,b:number,color:number,spin=0)=>{
      const ex=x+px*c+pz*d, ez=z-px*d+pz*c;
      dynamic.box(ex,elevation(ex,ez)+h,ez,a,y,b,color,angle+spin);
    };
    for(let i=0;i<8;i++){
      const t=i*Math.PI/4;
      box(.59*Math.cos(t),.13,.59*Math.sin(t),.35,.20,.25,0x65604e,t);
    }
    if(s.kind==="abandoned"){
      box(0,.035,0,.71,.064,.66,0x3e3730);
      box(.12,.12,-.11,.22,.21,.79,0x635048,-.5);
    }
    for(const side of [-1,1]){
      const x=side*3.35,z=1.1;
      box(x,.34,z,1.4,.15,.46,0x705543);
      box(x-.47,.17,z,.18,.32,.28,0x433a31);
      box(x+.47,.17,z,.18,.32,.28,0x433a31);
    }
    const tent=s.kind==="outlaws"?0x736855:s.kind==="abandoned"?0x605a54:0x75837a;
    const roofBase=s.kind==="abandoned"?1.5:2.1;
    for(let i=0;i<7;i++){
      const v=i/6, h=.8+roofBase*(1-Math.abs(2*v-1));
      box(v*3.7-1.85,h,4.1,.55,.13,2.4,tent+(i%2?.02*65536|0:0));
    }
    box(0,.49,5.27,3.8,.96,.14,0x62594d);
    box(-1.28,.47,2.99,.85,.66,.17,0x584936);
    box(1.33,.50,2.96,.80,.85,.32,0x786146);
    box(-3.2,.26,2.56,.84,.48,.75,0x605740);
    box(-3.2,.52,2.56,.88,.09,.78,0x999077);
    if(s.kind==="outlaws"){
      for(const side of [-1,1]){
        box(side*2.35,.33,-2.62,1.7,.45,.82,0x877b60);
        box(side*2.35,.66,-2.62,1.52,.24,.68,0x978c70);
      }
    }
  }
}
