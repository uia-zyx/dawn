import {fallBird} from "../config/birdAim";
import {animalCell,animalLimit,animalRadius,birdHealth,dogHealth,dogLimit,planWildlife,
  type PetDog,type WildlifeKind,type WildlifeSpawn} from "../config/animals";
import {peaceful,episodeActive} from "../config/episode";
import {insideCamp} from "./episode";
import {notify} from "./hud";
import {world as w} from "../engine/state";
import type {Point} from "../engine/types";
import {atBuilding,blocked,terrain} from "../engine/region";
import {moveEntity,obstacleAt,vehicleObstacleAt} from "../engine/collision";
import {dist} from "../engine/math";
import {chunks,destroyed} from "../engine/world";
import {clearLine,groundWaypoint,newGroundRoute} from "./navigation";
import {hurtPlayer} from "./player";
import {sound} from "./audio";

export type Wildlife=WildlifeSpawn & {
  home:Point; angle:number; step:number; hp:number; height:number; cooldown:number;
  radius:number; flash:number; phase:number; corpseUntil?:number; fallVelocity?:number;
};
const creatures=new Map<string,Wildlife>();
const plans=new Map<string,WildlifeSpawn[]>();
let stamp="", refreshAt=0, lastTime=0;
export const wildlife=()=>creatures.values();
const grounded=(p:Point)=>!blocked(p.x,p.z)&&!obstacleAt(p.x,p.z,.34,1)&&!vehicleObstacleAt(p.x,p.z,.34,1);

function habitat(p:Point,kind:WildlifeKind){
  if(atBuilding(p,kind==="dog"?1:0))return false;
  const t=terrain(p.x,p.z);
  return t.edge>2.2&&!t.wet&&t.h<34&&(kind==="bird"||grounded(p))&&
    (!!t.surface||t.road<32||t.forest>-.29||t.edge<24);
}
function refill(danger:boolean,force:boolean){
  if(!force&&w.elapsed<refreshAt)return;
  refreshAt=w.elapsed+2;
  for(const [k,a] of creatures)
    if(dist(a.home,w.player)>animalRadius+13||a.corpseUntil!==undefined&&w.elapsed>a.corpseUntil)creatures.delete(k);
  const x=Math.floor(w.player.x/animalCell),z=Math.floor(w.player.z/animalCell);
  const candidates:WildlifeSpawn[]=[];
  for(let i=x-2;i<=x+2;i++)for(let j=z-2;j<=z+2;j++){
    // Skip cells outside the active disk before terrain queries.
    if(Math.hypot((i+.5)*animalCell-w.player.x,(j+.5)*animalCell-w.player.z)>animalRadius+29)continue;
    const id=i+","+j;
    let planned=plans.get(id);
    if(!planned){planned=planWildlife(w.seed,i,j,danger,habitat);plans.set(id,planned);}
    for(const a of planned)
      if(!creatures.has(a.animalId)&&!destroyed.has(a.animalId)&&dist(a,w.player)<animalRadius&&
        !(a.infected&&episodeActive(w.episode)&&w.episode!.step<5&&insideCamp(a)))candidates.push(a);
  }
  if(plans.size>58)for(const id of plans.keys()){
    const [i,j]=id.split(",").map(Number);
    if(Math.max(Math.abs(x-i),Math.abs(z-j))>3)plans.delete(id);
  }
  candidates.sort((a,b)=>dist(a,w.player)-dist(b,w.player));
  let dogs=0;
  for(const a of creatures.values())dogs+=Number(a.kind==="dog");
  for(const a of candidates){
    if(creatures.size>=animalLimit)break;
    if(a.kind==="dog"&&dogs>=dogLimit)continue;
    dogs+=Number(a.kind==="dog");
    creatures.set(a.animalId,{...a,home:{x:a.x,z:a.z},angle:a.variant*.83,
      step:0,hp:a.kind==="dog"?dogHealth:birdHealth,height:a.kind==="bird"?2.4:0,
      cooldown:0,radius:a.kind==="dog"?.35:.18,flash:0,phase:a.variant*1.173});
  }
}

function walk(a:Point&{angle:number;step:number},to:Point,dt:number,speed:number){
  const gap=dist(a,to);
  if(gap<.15)return;
  a.angle=Math.atan2(to.x-a.x,to.z-a.z);
  const x=a.x,z=a.z, len=Math.min(gap,speed*dt), dx=Math.sin(a.angle)*len,dz=Math.cos(a.angle)*len;
  if(!blocked(x+dx,z+dz))moveEntity(a,dx,dz,.31,1);
  // Footfall rate follows travel, not the render rate or time spent idle.
  a.step+=Math.hypot(a.x-x,a.z-z)*6.8;
}
function circle(home:Point,angle:number,r:number):Point{
  return{x:home.x+Math.sin(angle)*r,z:home.z+Math.cos(angle)*r};
}
const audible=(a:Wildlife)=>w.player.moving&&!w.crouching&&dist(a,w.player)<5.4||w.gunshot>.25&&dist(a,w.player)<18;
function bite(a:Wildlife,damage:number,cooldown:number){
  if(a.cooldown>w.elapsed)return;
  a.cooldown=w.elapsed+cooldown; a.flash=.18;
  hurtPlayer(damage);
  const pet=w.pet;
  if(pet&&dist(a,pet)<1.55)pet.hp=Math.max(1,pet.hp-Math.ceil(damage*.65));
  sound(a.kind==="dog"?142:360,.11,.08,"triangle");
}
function updateAnimal(a:Wildlife,dt:number){
  if(a.hp<=0){
    if(a.kind==="bird"&&a.height>.02){const fall=fallBird(a.height,a.fallVelocity??0,dt);a.height=fall.height;a.fallVelocity=fall.velocity;a.step+=dt*8;}
    return;
  }
  a.flash=Math.max(0,a.flash-dt);
  const player=w.player, d=dist(a,player), close=w.floor===1&&!w.lift&&!player.car;
  const attack=a.infected&&close&&d<(a.kind==="bird"?16:14)&&dist(a.home,a)<26&&
    !atBuilding(player,-.35)&&!(episodeActive(w.episode)&&w.episode!.step<5&&insideCamp(player));
  const phase=a.phase+w.elapsed*(a.kind==="bird"?.88:.2);
  if(a.kind==="dog"){
    if(attack){
      walk(a,player,dt,4.4);
      if(d<1.28&&clearLine(a,player,.12,1))bite(a,9,1.22);
    }else if(!a.infected&&(d<2.8||audible(a))&&dist(a.home,a)<11){
      const angle=Math.atan2(a.x-player.x,a.z-player.z);
      walk(a,circle(a,angle,4),dt,3.8);
    }else{
      const cycle=(w.elapsed+a.phase*2)%12;
      if(cycle<8||dist(a.home,a)>7)walk(a,circle(a.home,phase,4.2),dt,1.45);
    }
    return;
  }
  const alert=attack||audible(a)||d<2.6;
  const cycle=(w.elapsed+a.phase*4)%19;
  const swoop=attack&&a.cooldown<=w.elapsed+.3;
  const flying=alert||cycle<13;
  const radius=7.1+a.variant*.34;
  const to=swoop?player:attack?circle(player,phase*1.34,4.8):
    flying?circle(a.home,phase,radius):a.home;
  const targetHeight=swoop?(d<3.7?.92:1.8): flying?3.5+Math.sin(phase*1.6)*1.25+(alert?1.18:0):.08;
  const pace=swoop?7.4:flying?4.7:2.5,gap=dist(a,to);
  if(gap>.12){
    a.angle=Math.atan2(to.x-a.x,to.z-a.z);
    const n=Math.min(gap,pace*dt);
    a.x+=Math.sin(a.angle)*n;a.z+=Math.cos(a.angle)*n;
  }
  const house=atBuilding(a);
  // Fly over roofs instead of passing through their walls; never land inside closed buildings.
  const h=house?Math.max(targetHeight,house.floors*2.8+1.3):targetHeight;
  a.height+=(h-a.height)*Math.min(1,dt*3.1);
  a.step+=dt*(flying?(alert?26:19):0);
  if(swoop&&d<1.25&&a.height<1.55&&clearLine(a,player,.08,1))bite(a,5,2.4);
  if(swoop&&d<2.2&&!clearLine(a,player,.1,1))a.cooldown=w.elapsed+1.1;
}

export function adoptDog(name:string, at?:Point):PetDog {
  if(w.pet)return w.pet;
  const preferred=at??circle(w.player,w.player.angle+Math.PI,1.6);
  const position=grounded(preferred)?preferred:Array.from({length:8},(_,i)=>
    circle(w.player,w.player.angle+Math.PI+i*Math.PI/4,2.1)).find(grounded)??{x:w.player.x,z:w.player.z};
  return w.pet={...position,name:name.trim().slice(0,35)||"Пёс",angle:w.player.angle,step:0,hp:100,waiting:false};
}
export function setPetWaiting(waiting:boolean){if(w.pet){w.pet.waiting=waiting;routes.delete(w.pet);}return w.pet;}
export function feedPet() {
  const p=w.pet;
  if(!p||p.hp>=100||w.supplies.food<=0)return false;
  w.supplies.food--;p.hp=Math.min(100,p.hp+35);return true;
}
let petWarnAt=0;
const routes=new WeakMap<PetDog,ReturnType<typeof newGroundRoute>>();
function followPet(dt:number){
  const dog=w.pet, player=w.player;
  if(!dog||dog.waiting||player.car||w.floor!==1||w.lift)return;
  const d=dist(dog,player);
  if(d<1.85)return;
  // Do not simulate a path blind across unloaded geometry. A dog left far
  // behind stays where you last saw it; return along the route to reunite.
  if(d>57 || !chunks.has(Math.floor(dog.x/32)+","+Math.floor(dog.z/32)))return;
  let route=routes.get(dog);
  if(!route){route=newGroundRoute();routes.set(dog,route);}
  const aim=circle(player,player.angle+Math.PI,1.52);
  const target=groundWaypoint(dog,grounded(aim)?aim:player,.31,1,false,route,w.elapsed);
  if(!target)return;
  const here={x:dog.x,z:dog.z},gap=dist(dog,target);
  const amount=Math.min(gap,dt*(d>11?6.7:d>5?5.15:2.9)*(dog.hp<30?.72:1));
  if(gap>.12&&!vehicleObstacleAt(dog.x+(target.x-dog.x)*amount/gap,
    dog.z+(target.z-dog.z)*amount/gap,.31,1))walk(dog,target,dt,amount/Math.max(.001,dt));
  if(dist(here,dog)<dt*.05)route.recheck=Math.min(route.recheck,w.elapsed+.3);
}
export function updateAnimals(dt:number){
  const danger=!peaceful(w.episode), key=w.seed+"@"+Number(danger);
  const reset=key!==stamp||w.elapsed<lastTime;
  lastTime=w.elapsed;
  if(reset){stamp=key;creatures.clear();plans.clear();petWarnAt=0;}
  if(w.floor===1&&!w.lift)refill(danger,reset);
  for(const a of creatures.values())
    if(w.player.hp>0&&dist(a,w.player)<animalRadius+14)updateAnimal(a,dt);
  followPet(dt);
  const dog=w.pet;
  if(danger&&dog&&!dog.waiting&&w.floor===1&&!w.player.car&&dist(dog,w.player)<5&&w.elapsed>=petWarnAt&&dog.hp>0){
    const threat=w.zombies.some(z=>z.hp>0&&dist(z,dog)<7.8)||[...creatures.values()].some(a=>a.infected&&a.hp>0&&dist(a,dog)<7.8);
    if(threat){petWarnAt=w.elapsed+12;sound(155,.12,.06,"triangle");notify(dog.name+" насторожился · рядом заражённые");}
  }
}
export function hurtAnimal(a:Wildlife,amount:number){
  if(a.hp<=0)return;
  a.hp=Math.max(0,a.hp-amount); a.flash=.17;
  if(a.hp===0){destroyed.add(a.animalId);a.fallVelocity=0;a.corpseUntil=w.elapsed+8+Math.sqrt(2*Math.max(0,a.height)/9.81);}
}
