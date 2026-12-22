import {birdScreenOffset,raySphere,shotDirection, type Position3} from "../config/birdAim";
import {camera} from "../engine/render";
import {elevation,atBuilding,ruinKey} from "../engine/region";
import {obstacleAt} from "../engine/collision";
import {rand} from "../engine/math";
import {destroyed} from "../engine/world";
import {world} from "../engine/state";
import {wildlife,hurtAnimal,type Wildlife} from "./animals";
const center=(a:Wildlife):Position3=>({x:a.x,y:elevation(a.x,a.z)+a.height+.14,z:a.z});
export function aimedBird(mouseX:number,mouseY:number){
  if(world.floor!==1||world.lift||world.player.car)return;
  const view={x:camera.position.x,y:camera.position.y,z:camera.position.z,right:camera.orthoRight!,top:camera.orthoTop!};
  const nx=2*mouseX/innerWidth-1,ny=2*mouseY/innerHeight-1;
  let best:Wildlife|undefined,score=Infinity;
  for(const a of wildlife()){
    if(a.kind!=="bird"||a.hp<=0||Math.hypot(a.x-world.player.x,a.z-world.player.z)>31)continue;
    const d=birdScreenOffset(view,nx,ny,center(a));
    // Include visible wings and a small crosshair margin, not the whole flock.
    const width=a.height>.3?.59:.31;
    const n=(d.x/width)**2+(d.y/.38)**2;
    if(n<=1&&n<score){best=a;score=n;}
  }
  return best;
}
export function fireAtBird(a:Wildlife,damage:number,spread:number,range:number){
  const player=world.player;
  const origin={x:player.x+.8*Math.sin(player.angle),z:player.z+.8*Math.cos(player.angle),y:elevation(player.x,player.z)+1.15};
  const target=center(a);
  const direction=shotDirection(origin,target,rand(-spread,spread),rand(-spread*.65,spread*.65));
  // A bird can occupy a visible wing-sized volume; use a tighter torso
  // radius on the ground, retain weapon-specific spread and maximum range.
  const hit=a.hp>0?raySphere(origin,direction,target,a.height>.3?.46:.27,range):undefined;
  const length=hit??range;
  let travel=length,blocked=false;
  const room=atBuilding(player,-.18);
  for(let t=.18;t<travel;t+=.19){
    const x=origin.x+direction.x*t,z=origin.z+direction.z*t,y=origin.y+direction.y*t;
    const ground=elevation(x,z);
    if(y<ground+.045){travel=t;blocked=true;break;}
    const house=atBuilding({x,z},-.18);
    // Air shots from outside cannot pass through a building volume. In an
    // interior, the immediate containing room still uses its actual walls.
    if(house&&house!==room&&!destroyed.has(ruinKey(house))&&y<ground+house.floors*2.8+.28){
      travel=t;blocked=true;break;
    }
    const floor=1+Math.max(0,Math.floor((y-ground)/2.8));
    const o=obstacleAt(x,z,.055,floor);
    if(o&&y<elevation(o.x,o.z)+(Math.max(1,o.floor??1)-1)*2.8+o.height+.09){
      travel=t;blocked=true;break;
    }
  }
  if(hit!==undefined&&!blocked)hurtAnimal(a,damage);
  world.tracers.push({x:origin.x+direction.x*travel/2,z:origin.z+direction.z*travel/2,
    height:origin.y+direction.y*travel/2,angle:Math.atan2(direction.x,direction.z),
    pitch:-Math.asin(direction.y),length:travel,life:.14});
}
