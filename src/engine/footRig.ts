/** Visual-only legs: persistent world-space contact during stance, two-bone knee
 * solution, and a sampled support surface. Does not alter player collision. */
export type Joint={x:number;y:number;z:number};
export interface Contact {x:number;z:number;swing:boolean}
export const joint=(x:number,y:number,z:number):Joint=>({x,y,z});
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
export function smoothYaw(current:number,goal:number,dt:number,rate=20,maxLag=.30){
  const turn=Math.atan2(Math.sin(goal-current),Math.cos(goal-current));
  return goal-clamp(turn*Math.exp(-dt*rate),-maxLag,maxLag);
}
export function localFoot(p:{x:number;z:number},yaw:number,local:{x:number;z:number}){
  const c=Math.cos(yaw),s=Math.sin(yaw);
  return {x:p.x+c*local.x+s*local.z,z:p.z-s*local.x+c*local.z};
}
export function fromTerrain(p:{x:number;z:number},yaw:number,point:{x:number;z:number}){
  const c=Math.cos(yaw),s=Math.sin(yaw),x=point.x-p.x,z=point.z-p.z;
  return {x:c*x-s*z,z:s*x+c*z};
}
/** A swing can seek a new contact. Stance ignores local gait motion and body
 * yaw until the knee's reach would be exceeded. That limit also unwedges turns. */
export function footContact(old:Contact|undefined,wanted:{x:number;z:number},
  hip:{x:number;z:number},swing:boolean,dt:number){
  if(!old||Math.hypot(wanted.x-old.x,wanted.z-old.z)>2.0)return {...wanted,swing};
  const reach=Math.hypot(old.x-hip.x,old.z-hip.z);
  if(!swing&&!old.swing&&reach<.51)return old;
  const t=!swing&&old.swing ? .68 : 1-Math.exp(-dt*(swing?27:16));
  return {x:old.x+(wanted.x-old.x)*t,z:old.z+(wanted.z-old.z)*t,swing};
}
/** The knee is intersection of two spheres biased toward a forward pole. */
export function kneeJoint(hip:Joint,ankle:Joint,pole:Joint,thigh=.38,shin=.37){
  const dx=ankle.x-hip.x,dy=ankle.y-hip.y,dz=ankle.z-hip.z;
  const distance=Math.max(.00001,Math.hypot(dx,dy,dz));
  const ux=dx/distance,uy=dy/distance,uz=dz/distance;
  const d=clamp(distance,Math.abs(thigh-shin)+.001,thigh+shin-.001);
  const mid=(thigh*thigh-shin*shin+d*d)/(2*d);
  const offset=Math.sqrt(Math.max(0,thigh*thigh-mid*mid));
  const dot=pole.x*ux+pole.y*uy+pole.z*uz;
  let px=pole.x-dot*ux,py=pole.y-dot*uy,pz=pole.z-dot*uz;
  if(Math.hypot(px,py,pz)<.001){px=-uy;py=ux;pz=0;}
  const scale=offset/Math.max(.00001,Math.hypot(px,py,pz));
  return joint(hip.x+ux*mid+px*scale,hip.y+uy*mid+py*scale,hip.z+uz*mid+pz*scale);
}
/** Same 16 horizontal treads and 4-metre flight as the drawn stair pieces. */
export function treadOffset(lower:number,z:number,storey:number){
  const tread=(Math.min(15,Math.max(0,Math.floor(z*4)))+.5)/16;
  return (lower-1+(lower%2?1-tread:tread))*storey+.005;
}
type Rig = {yaw:number;at:number;x:number;z:number;feet:Map<number,Contact>};
const rigs=new WeakMap<object,Rig>();
export function contactRig(e:object,x:number,z:number,yaw:number,now:number,snappy:boolean){
  let rig=rigs.get(e);
  if(!rig||rig.at>now||Math.hypot(x-rig.x,z-rig.z)>1.9){
    rig={yaw,at:now,x,z,feet:new Map()};
    rigs.set(e,rig);
  }
  const dt=clamp(now-rig.at,0,.08);
  rig.yaw=smoothYaw(rig.yaw,yaw,dt,snappy?38:20,snappy?.17:.31);
  rig.at=now;rig.x=x;rig.z=z;
  return {rig,dt};
}
