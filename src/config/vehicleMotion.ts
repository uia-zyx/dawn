export type VehiclePose={x:number;z:number;angle:number;vx:number;vz:number;steer:number;wheel:number};
export const wrapAngle=(delta:number)=>Math.atan2(Math.sin(delta),Math.cos(delta));
const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));
export function interpolateVehicle(a:VehiclePose,b:VehiclePose,alpha:number):VehiclePose{
 const t=clamp(alpha,0,1),mix=(x:number,y:number)=>x+(y-x)*t;
 return {x:mix(a.x,b.x),z:mix(a.z,b.z),vx:mix(a.vx,b.vx),vz:mix(a.vz,b.vz),
   steer:mix(a.steer,b.steer),angle:a.angle+wrapAngle(b.angle-a.angle)*t,
   wheel:a.wheel+wrapAngle(b.wheel-a.wheel)*t};
}
export type ChassisPose={y:number;pitch:number;roll:number};
export function dampChassis(previous:ChassisPose,target:ChassisPose,dt:number):ChassisPose{
 // Wheels retain exact contact with the terrain. The sprung mass follows
 // independently and may lag by at most 18 cm/5.2 degrees.
 const follow=(a:number,b:number,rate:number,limit:number)=>
   clamp(b+(a-b)*Math.exp(-rate*Math.max(0,dt)),b-limit,b+limit);
 return {y:follow(previous.y,target.y,14,.18),pitch:follow(previous.pitch,target.pitch,12,.09),
   roll:follow(previous.roll,target.roll,12,.09)};
}
/** Environment limits are braking targets, not instantaneous changes to
 * momentum. Damage/impact still applies its actual severe speed loss. */
export function smoothSpeedLimit(speed:number,limit:number,absolute:number,dt:number){
 const sign=Math.sign(speed), magnitude=Math.min(Math.abs(speed),sign<0?Math.min(10,absolute):absolute),
 max=sign<0?Math.min(10,limit):limit;
 if(magnitude<=max)return sign*magnitude;
 return sign*(max+(magnitude-max)*Math.exp(-8*Math.max(0,dt)));
}
