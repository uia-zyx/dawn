import { dachaTrafficLane } from "../config/dachaDrive";
import { episodeMap } from "../engine/episodeLayout";
import { peaceful } from "../config/episode";
import { carOverlaps } from "../engine/carFootprint";
import { avenues, greenLight, joinLanes, laneAt, laneRadius, nodeId, type Avenue } from "../engine/cityRoutes";
import { shore, townDistrictAt } from "../engine/region";
import { sample, seedKey } from "../engine/scenery";
import { world } from "../engine/state";
import type { Car, Person, Point } from "../engine/types";

type Traveler= { road:Avenue; distance:number; index:number; hops:number; idle:number;
  choice?:Avenue; turn:number; offset:number; cruise:number; pace:number };
type Driver={ path:Traveler; car:Car };
type Pedestrian={ path:Traveler; person:Person };
export const cityDrivers:Driver[]=[];
export const cityPedestrians:Pedestrian[]=[];
const paint=[0x9a4f38,0xc0ad8e,0x346181,0x6a7955,0xb0904c,0x738091,0xd4cdba,0x598079,0x5d4652];
let district:ReturnType<typeof townDistrictAt>, network:ReturnType<typeof avenues>|undefined,
  seed=-1, nextScan=0,lastTime=-1;
const square=(a:Point,b:Point)=>(a.x-b.x)**2+(a.z-b.z)**2;
const following=(a:Avenue,b:Avenue)=>a.id===b.id;
const validSide=(p:Point)=>shore(p.x,p.z)>.30;

function clearDriving(at:Point,angle:number,actor?:Car){
  const {player,cars,floor}=world;
  const dx=Math.sin(angle),dz=Math.cos(angle);
  const front={x:at.x+dx*2.7,z:at.z+dz*2.7}, probe={x:front.x+dx*.5,z:front.z+dz*.5};
  const drive = world.episode?.step===1 ? episodeMap?.drive : undefined;
  if(drive&&(dachaTrafficLane(at,drive)||dachaTrafficLane(front,drive)))return false;
  if(floor===1&&!player.car&&(square(player,front)<1.70**2||square(player,at)<1.36**2))return false;
  const blocks=(car:Car)=> car!==actor&&
    (carOverlaps(car,front.x,front.z,.74)||carOverlaps(car,probe.x,probe.z,.67)
    ||carOverlaps(car,at.x,at.z,.78));
  return !cars.some(blocks)&&!cityDrivers.some(({car})=>blocks(car))
    && !cityPedestrians.some(({person})=>square(person,front)<1.03**2);
}
function pick(path:Traveler,ped:boolean) {
  const exits=network?.byNode.get(nodeId(path.road.to))??[];
  const sides=exits.filter(r=>nodeId(r.to)!==nodeId(path.road.from));
  const options=(sides.length?sides:exits).filter(r=>!ped||validSide(laneAt(r,6,path.offset)));
  const roll=sample(seed,path.index,path.hops,7128);
  const straight=options.find(r=>r.x===path.road.x&&r.z===path.road.z);
  return straight&&roll<.51?straight:options[Math.floor(roll*options.length)];
}
function move(path:Traveler,actor:Car|Person,dt:number,ped:boolean){
  const radius=ped?5.2:4.7;
  const limit=path.road.length-laneRadius(path.road,radius);
  const turn=path.choice;
  const before=path.distance;
  const controlled=(network?.byNode.get(nodeId(path.road.to))?.length??0)>=3;
  const red=!turn&&controlled&&!greenLight(path.road,world.elapsed);
  const stopLine=Math.max(laneRadius(path.road,radius),limit-2.65);
  const stop=red&&before<=stopLine ? stopLine:limit;
  const target=ped ? path.cruise : Math.min(path.cruise,turn?3.9:red&&before<=stop?
    Math.sqrt(Math.max(0,(stop-before)*9))+.25:path.cruise);
  path.pace=ped?target:Math.max(0,path.pace+Math.max(-7*dt,Math.min(3*dt,target-path.pace)));
  const distance=path.pace*dt;
  const pivot=turn ? Math.min(1,path.turn+distance/(radius*2.15)) : 0;
  let meter=Math.min(stop,before+distance);
  if(ped&&world.floor===1&&square(world.player,actor)<.57**2)meter=before;
  const pos=turn?joinLanes(path.road,turn,pivot,path.offset,radius):laneAt(path.road,Math.max(before,meter),path.offset);
  const moved=square(actor,pos)>1e-10;
  const angle=moved?Math.atan2(pos.x-actor.x,pos.z-actor.z):actor.angle;
  const allowed=ped ? validSide(pos) && !cityDrivers.some(({car})=>carOverlaps(car,pos.x,pos.z,.46))
    : clearDriving(pos,angle,actor as Car);
  if(allowed&&moved){
    Object.assign(actor,pos,{angle});
    path.idle=0;
    path.distance=Math.max(before,meter);
    path.turn=pivot;
  } else if(!moved || !allowed)path.idle+=dt;
  if(turn&&path.turn>=1){
    path.road=turn;
    path.distance=laneRadius(turn,radius);
    path.choice=undefined;
    path.turn=0;
    path.hops++;
  } else if(!turn&&path.distance>=limit-1e-6){
    path.choice=pick(path,ped);
  }
  if("fuel" in actor){
    if(!allowed)path.pace=0;
    actor.speed=moved&&allowed?path.pace:0;
    actor.braking=!actor.speed;
    actor.wheel=(actor.wheel??0)+actor.speed*dt*2.5;
  } else {
    actor.moving=moved&&allowed;
    if(actor.moving)actor.step+=dt*8.6;
  }
}
function replenish(center:Point,initial:boolean){
  if(!network)return;
  const seen=new Set(cityDrivers.map(a=>a.path.index).concat(cityPedestrians.map(a=>a.path.index)));
  const eligible=network.all.filter(r=>Math.abs(center.x-(r.from.x+r.to.x)/2)<82&&Math.abs(center.z-(r.from.z+r.to.z)/2)<82);
  type Slot={path:Traveler;pos:Point;angle:number;ped:boolean;rank:number};
  const candidates:Slot[]=[];
  for(const road of eligible)for(const ped of [false,true])for(let n=0;n<(ped?3:2);n++){
    const index=Math.floor(sample(seed,road.from.x*13+road.to.x*31,road.from.z*23+road.to.z*43,7140+n+Number(ped)*4)*2**31);
    if(seen.has(index))continue;
    const raw=road.length*(.16+.24*n+sample(seed,index,0,7149)*.13),
      cap=laneRadius(road,ped?5.2:4.7), distance=Math.max(cap,Math.min(road.length-cap,raw)),
      offset=ped?4.6+sample(seed,index,0,7150)*.62:1.75;
    const pos=laneAt(road,distance,offset), d2=square(pos,center);
    if(d2<(initial?7:29)**2||d2>65**2||ped&&!validSide(pos))continue;
    candidates.push({path:{road,distance,index,offset,hops:0,idle:0,turn:0,
      pace:ped?1.35:3.0,cruise:ped?1.06+sample(seed,index,0,7151)*.54:4.8+sample(seed,index,0,7151)*2.5},
      pos,angle:Math.atan2(road.x,road.z),ped,rank:d2+(n*170)+sample(seed,index,0,7152)*840});
  }
  candidates.sort((a,b)=>a.rank-b.rank);
  for(const {path,pos,angle,ped} of candidates){
    if(ped){
      if(cityPedestrians.length>=24||cityPedestrians.some(a=>square(a.person,pos)<2.3**2))continue;
      if(world.cars.some(car=>carOverlaps(car,pos.x,pos.z,.6)))continue;
      cityPedestrians.push({path,person:{...pos,angle,hp:100,step:path.index%9,moving:true,
        type:"civilian",outfit:path.index%24}});
    } else {
      if(cityDrivers.length>=13 || !clearDriving(pos,angle)||cityDrivers.some(a=>
        following(a.path.road,path.road)&&Math.abs(a.path.distance-path.distance)<6.1
        ||square(a.car,pos)<2.6**2))continue;
      cityDrivers.push({path,car:{...pos,angle,speed:0,vx:0,vz:0,hp:100,maxHp:100,hitCD:0,
        fuel:100,color:paint[path.index%paint.length],style:path.index%7===0?"van":path.index%9===0?"pickup":"sedan"}});
    }
  }
}

export function updateCityLife(dt:number){
  const center=world.player;
  const area=peaceful(world.episode)?townDistrictAt(center.x,center.z):undefined;
  const active=area && Math.max(Math.abs(center.x-area.hub.x),Math.abs(center.z-area.hub.z))<=area.extent+30 ? area : undefined;
  if(!active||active!==district||world.elapsed<lastTime){
    cityDrivers.length=cityPedestrians.length=0;
    district=active;
    network=active&&avenues(active.streets);
    seed=seedKey(world.seed);
    nextScan=0;
  }
  lastTime=world.elapsed;
  if(!active)return;
  for(let i=cityDrivers.length-1;i>=0;i--){
    const {path,car}=cityDrivers[i];
    if(square(center,car)>83**2||path.idle>39&&square(center,car)>27**2||
      (world.episode?.step===1&&episodeMap&&dachaTrafficLane(car,episodeMap.drive)))cityDrivers.splice(i,1);
    else move(path,car,dt,false);
  }
  for(let i=cityPedestrians.length-1;i>=0;i--){
    const {path,person}=cityPedestrians[i];
    if(square(center,person)>75**2||path.idle>16&&square(center,person)>23**2)cityPedestrians.splice(i,1);
    else move(path,person,dt,true);
  }
  if(world.elapsed>=nextScan){
    replenish(center,nextScan===0);
    nextScan=world.elapsed+1.6;
  }
}
