import {world} from "./state";
import type {Prop} from "./types";
import {doorDuration,doorSweepOccupied,easedDoor,type DoorStyle} from "./doorGeometry";
type Motion={side:number;style:DoorStyle;from:number;to:number;at:number};
const doors=new WeakMap<Prop,Motion>();
export function registerDoor(o:Prop,side:number,style:DoorStyle){
  const to=Number(world.openDoors.has(o.id));
  doors.set(o,{side,style,from:to,to,at:world.elapsed-doorDuration});
}
function motion(o:Prop){
  let m=doors.get(o);
  if(!m){registerDoor(o,1,o.facade?"glass":"wood");m=doors.get(o)!;}
  return m;
}
function sample(m:Motion){return m.from+(m.to-m.from)*easedDoor((world.elapsed-m.at)/doorDuration);}
export function doorProgress(o:Prop){
  const m=motion(o),target=Number(world.openDoors.has(o.id));
  if(world.elapsed<m.at){m.at=world.elapsed-doorDuration;m.from=m.to=target;}
  if(target!==m.to){m.from=sample(m);m.to=target;m.at=world.elapsed;}
  return sample(m);
}
export function doorSide(o:Prop){return motion(o).side;}
export function doorStyle(o:Prop){return motion(o).style;}
export function occupiedDoor(o:Prop,progress=doorProgress(o)){
  const side=doorSide(o),near=(p:{x:number;z:number},r:number)=>
    Math.abs(p.x-o.x)<o.w+o.d+r&&Math.abs(p.z-o.z)<o.w+o.d+r&&doorSweepOccupied(o,side,progress,p,r);
  if(world.floor===1&&!world.player.car&&near(world.player,.38))return true;
  if(world.people.some(p=>p.hp>0&&(p.floor??1)===1&&near(p,.33)))return true;
  if(world.zombies.some(p=>p.hp>0&&near(p,p.radius)))return true;
  return world.cars.some(p=>near(p,2.25));
}
export function protectClosingDoor(o:Prop){
  const m=motion(o),p=doorProgress(o);
  if(m.to===0&&p>0&&occupiedDoor(o,p)){
    world.openDoors.add(o.id);doorProgress(o);
  }
  return doorProgress(o);
}
