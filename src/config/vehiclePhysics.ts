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
export function rutGain(depth:number,load:number,speed:number,slip:number,dt:number) {
  if(depth<.28||load<=0)return 0;
  return Math.max(0,(depth-.27)*load*(.12+Math.min(1,Math.abs(speed)/7)*.34+unit(slip)*.41)*dt);
}
