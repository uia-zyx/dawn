import type { Point } from "./types";
import type { CityStreet } from "./urbanPlan";

export type Avenue=Readonly<{ from:Point; to:Point; x:number; z:number; length:number; main:boolean; id:string }>;
export const nodeId=(p:Point)=>p.x+","+p.z;
export function direction(from:Point,to:Point,main:boolean):Avenue {
  const x=to.x-from.x,z=to.z-from.z,length=Math.hypot(x,z)||1;
  return {from,to,x:x/length,z:z/length,length,main,id:nodeId(from)+">"+nodeId(to)};
}
export function avenues(streets:readonly CityStreet[]){
  const byNode=new Map<string,Avenue[]>(), all:Avenue[]=[];
  for(const s of streets)for(const edge of [direction(s.a,s.b,s.main),direction(s.b,s.a,s.main)]){
    all.push(edge);
    const key=nodeId(edge.from), list=byNode.get(key);
    if(list)list.push(edge);else byNode.set(key,[edge]);
  }
  return {byNode,all};
}
export function laneAt(road:Avenue,meters:number,side:number):Point {
  return {x:road.from.x+road.x*meters+road.z*side,z:road.from.z+road.z*meters-road.x*side};
}
export const laneRadius=(road:Avenue,radius:number)=>Math.min(radius,road.length*.43);
export function joinLanes(incoming:Avenue,outgoing:Avenue,t:number,side:number,radius:number):Point {
  const rear=laneRadius(incoming,radius), front=laneRadius(outgoing,radius);
  const a=laneAt(incoming,incoming.length-rear,side), b=laneAt(outgoing,front,side);
  const c={x:a.x+incoming.x*rear*.92,z:a.z+incoming.z*rear*.92},
    d={x:b.x-outgoing.x*front*.92,z:b.z-outgoing.z*front*.92};
  const u=1-t;
  return {x:u*u*u*a.x+3*u*u*t*c.x+3*u*t*t*d.x+t*t*t*b.x,
    z:u*u*u*a.z+3*u*u*t*c.z+3*u*t*t*d.z+t*t*t*b.z};
}
export type SignalPhase = "x"|"z"|"all-red";
export function junctionPhase(p:Point,time:number):SignalPhase {
  const offset=((p.x*.057+p.z*.083)%10+10)%10;
  const phase=((time+offset)%24+24)%24;
  return phase<10?"x":phase<12?"all-red":phase<22?"z":"all-red";
}
export function greenLight(road:Avenue,time:number){
  return junctionPhase(road.to,time)===(road.x?"x":"z");
}
