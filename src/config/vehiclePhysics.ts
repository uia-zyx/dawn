import {qualityProfiles} from "./qualityProfiles";
import type { VehicleStyle } from "./offroad";
export type Panels = { front:number; rear:number; left:number; right:number };
export type Panel = keyof Panels;
export const emptyPanels=():Panels=>({front:0,rear:0,left:0,right:0});
const unit=(n:number)=>Math.max(0,Math.min(1,n));
export function impactPanel(angle:number,dx:number,dz:number):Panel {
  const x=dx*Math.cos(angle)-dz*Math.sin(angle);
  const z=dx*Math.sin(angle)+dz*Math.cos(angle);
  return Math.abs(x)>.72*Math.abs(z) ? (x>=0?"right":"left") : z>=0 ? "front" : "rear";
}
export function crush(panels:Panels,side:Panel,speed:number,hardness=1):Panels {
  const energy=unit((speed-1)/18);
  const change=unit((energy*.27+energy*energy*.57)*hardness);
  return {...panels,[side]:unit(panels[side]+change)};
}
export function repairPanels(panels:Panels,amount:number):Panels {
  return {front:unit(panels.front-amount),rear:unit(panels.rear-amount),
    left:unit(panels.left-amount),right:unit(panels.right-amount)};
}
const clearance = (style?:VehicleStyle)=>style==="pickup" ?.94 : style==="van" ?.76 : .66;
export function waterPhysics(depth:number,intake:number,old:number,dt:number,style?:VehicleStyle) {
  const range=clearance(style);
  const top=unit(depth/(range+.39));
  const threat=unit((intake-range*.49)/(range*.63));
  const waterlog=unit(old+dt*(threat>.08?threat*.52:depth<range*.45?-.38:-.045));
  // Shallow water is passable and reversible. Below the intake, loss of
  // traction and flooding cut propulsion; momentum still carries the hull.
  return {
    waterlog, stalled:waterlog>=.87,
    power: (waterlog>=.87 ? 0 : 1-waterlog*.55)*(1-top*.83),
    traction:1-top*.69,
    drag:top*3.0+top*top*1.25,
    top:1-top*.83,
  };
}
export function rutGain(depth:number,load:number,speed:number,slip:number,dt:number,profile=qualityProfiles.rut) {
  if(depth<.28||load<=0)return 0;
  return Math.max(0,(depth-.27)*load*(.12+Math.min(1,Math.abs(speed)/7)*profile.rolling+unit(slip)*profile.slip)*dt);
}

export const wheelPositions = [
  [-1, -1.3], [-1, 1.3], [1, -1.3], [1, 1.3],
] as const;
export type LooseWheel = {
  x:number; z:number; height:number; vx:number; vz:number; vy:number;
  angle:number; spin:number; life:number; slot:number;
};

export function lostWheelCount(mask:number) {
  return [0,1,2,3].reduce((n,i)=>n+Number(Boolean(mask&(1<<i))),0);
}
export function wheelForImpact(angle:number,dx:number,dz:number,mask=0) {
  const x=dx*Math.cos(angle)-dz*Math.sin(angle);
  const z=dx*Math.sin(angle)+dz*Math.cos(angle);
  const slot=(x>=0?2:0)+(z>=0?1:0);
  return mask&(1<<slot)?undefined:slot;
}
export function detachesWheel(impact:number,panelDamage:number,hitSide:boolean) {
  return hitSide ? impact>=13 && panelDamage>=.52 : impact>=17 && panelDamage>=.65;
}
export function wheelHandling(mask:number) {
  const count=lostWheelCount(mask);
  const left=Number(!!(mask&1))+Number(!!(mask&2));
  const right=Number(!!(mask&4))+Number(!!(mask&8));
  return {power:Math.max(.1,1-count*.27),grip:Math.max(.16,1-count*.25),
    speed:Math.max(.11,1-count*.26),drag:count*.58,pull:(right-left)*.13};
}
export function fireCanStart(water:number,fuel:number,impact:number,frontDamage:number) {
  return water<=.10 && fuel>.2 && impact>=13 && frontDamage>=.68;
}
export function advanceVehicleFire(remaining:number,water:number,rain:number,dt:number) {
  if(water>.10)return 0;
  return Math.max(0,remaining-dt*(1+Math.max(0,rain)*.8));
}
