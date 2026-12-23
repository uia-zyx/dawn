import type {Panels} from "./vehiclePhysics";

/** A horizontal rigid hull. Rotation matches the game's forward +Z axis. */
export type Box2={x:number;z:number;angle:number;halfW:number;halfD:number};
type V={x:number;z:number};
export type HullContact={time:number;nx:number;nz:number};
export type HullSource={x:number;z:number;angle:number;panels?:Panels};
const EPS=1e-8;
export function vehicleHull(car:HullSource):Box2{
 const front=2.065-(car.panels?.front??0)*.53,rear=2.065-(car.panels?.rear??0)*.49;
 const offset=(front-rear)*.5;
 return {x:car.x+Math.sin(car.angle)*offset,z:car.z+Math.cos(car.angle)*offset,
   angle:car.angle,halfW:1,halfD:(front+rear)*.5};
}
const axes=(b:Box2):readonly [V,V]=>{
 const c=Math.cos(b.angle),s=Math.sin(b.angle);return [{x:c,z:-s},{x:s,z:c}];
};
const dot=(a:V,b:V)=>a.x*b.x+a.z*b.z;
const extent=(b:Box2,a:readonly [V,V],n:V)=>b.halfW*Math.abs(dot(a[0],n))+b.halfD*Math.abs(dot(a[1],n));
export function boxBounds(b:Box2,dx=0,dz=0){
 const a=axes(b),wx=extent(b,a,{x:1,z:0}),wz=extent(b,a,{x:0,z:1});
 return {minX:b.x-wx+Math.min(0,dx),minZ:b.z-wz+Math.min(0,dz),
 maxX:b.x+wx+Math.max(0,dx),maxZ:b.z+wz+Math.max(0,dz)};
}
/** Continuous separating axis test over translation, not a circle at the
 * car centre or one rectangle projected on the other car's axes only.
 * A shallow existing overlap (old saves/parking) may be exited but never
 * deepened. A contact exactly parallel to an edge does not prevent sliding. */
export function sweepHull(a:Box2,b:Box2,dx:number,dz:number):HullContact|null{
 if(Math.abs(dx)+Math.abs(dz)<EPS)return null;
 const aa=axes(a),ba=axes(b),delta={x:b.x-a.x,z:b.z-a.z},travel={x:dx,z:dz};
 let enter=-Infinity,exit=Infinity,normal:V=aa[0],startDepth=Infinity,endDepth=Infinity;
 let startAxis:V=aa[0],startP=0;
 for(const n of [...aa,...ba]){
   const p=dot(delta,n),v=dot(travel,n),r=extent(a,aa,n)+extent(b,ba,n);
   const p0=r-Math.abs(p),p1=r-Math.abs(p-v);
   if(p0<startDepth){startDepth=p0;startAxis=n;startP=p;}
   endDepth=Math.min(endDepth,p1);
   if(Math.abs(v)<EPS){
     if(p0<=EPS)return null;
     continue;
   }
   const t1=(p-r)/v,t2=(p+r)/v,lo=Math.min(t1,t2),hi=Math.max(t1,t2);
   if(lo>enter){enter=lo;normal={x:n.x*Math.sign(v),z:n.z*Math.sign(v)};}
   exit=Math.min(exit,hi);
   if(enter>=exit-EPS)return null;
 }
 if(startDepth>EPS){
   if(endDepth<startDepth-EPS)return null;
   // Nearest separating direction, allowing retreat from old overlaps.
   const sign=Math.sign(startP)||Math.sign(dot(travel,startAxis))||1;
   return {time:0,nx:startAxis.x*sign,nz:startAxis.z*sign};
 }
 if(exit<=EPS||enter>1||enter>=exit-EPS)return null;
 return {time:Math.max(0,enter),nx:normal.x,nz:normal.z};
}
/** Leave a 2 cm skin between rigid bodies to avoid numerical recontacts.
 * Keep actual traveled distance available for fuel and wheel track accounting. */
export function contactTravel(dx:number,dz:number,hit:HullContact|null,skin=.02){
 const length=Math.hypot(dx,dz),t=hit?Math.max(0,hit.time-skin/Math.max(length,EPS)):1;
 return {dx:dx*t,dz:dz*t,remaining:1-t};
}
