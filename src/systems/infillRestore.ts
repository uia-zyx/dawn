import { obstacleAt } from "../engine/collision";
import { shore } from "../engine/region";
import { world } from "../engine/state";
import { newCityObstacles } from "../engine/world";
import type { Point } from "../engine/types";

// Older saves may be exactly on a point that was empty before city infill.
// Do not modify ordinary saves, story positions, floors, or vehicle state.
export function recoverInfillRestore() {
  const {player,floor,lift}=world;
  if(floor!==1||lift)return false;
  const car=player.car;
  const s=Math.sin(car?.angle??0),c=Math.cos(car?.angle??0);
  const local=car?[-1.42,0,1.42].map(a=>({x:a*s,z:a*c})): [{x:0,z:0}];
  const radius=car?.style==="van" ? 1.01 : car ? .88 : .43;
  const hit=(p:Point)=>local.map(d=>obstacleAt(p.x+d.x,p.z+d.z,radius,1));
  if(!hit(player).some(o=>o&&newCityObstacles.has(o)))return false;
  for(let r=.42;r<=5.4;r+=.36)for(let k=0;k<20;k++){
    const angle=k*.31415926536;
    const p={x:player.x+Math.sin(angle)*r,z:player.z+Math.cos(angle)*r};
    if(local.some(d=>shore(p.x+d.x,p.z+d.z)<.75)||hit(p).some(Boolean))continue;
    player.x=p.x;player.z=p.z;
    if(car){car.x=p.x;car.z=p.z;}
    return true;
  }
  return false;
}
