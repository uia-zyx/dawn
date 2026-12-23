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

/** Integrate longitudinal engine force, slope and rolling drag analytically
 * for each fixed simulation step. A firm brake resists downhill creep.
 * No frame-dependent Euler overshoot or a stationary car creeping through a
 * wall because the accelerator is still pressed. */
export function longitudinalSpeed(speed:number,throttle:number,enginePower:number,grade:number,drag:number,braking:boolean,dt:number){
 const elapsed=Math.max(0,dt),input=clamp(throttle,-1,1);
 const force=input*enginePower*(braking?.22:1)-grade*6;
 const k=Math.max(.001,drag)+(input===0?1.25:0)+(braking?4.5:0);
 const decay=Math.exp(-k*elapsed);
 const next=speed*decay+force*(-Math.expm1(-k*elapsed))/k;
 // Static brake holds when the available brake force exceeds the grade.
 if(braking&&Math.abs(next)<.28&&Math.abs(force)<=6)return 0;
 return next;
}
export function collisionVelocity(vx:number,vz:number,nx:number,nz:number,restitution:number){
 const impact=Math.max(0,vx*nx+vz*nz);
 const bounce=impact*(1+clamp(restitution,0,1));
 return {vx:vx-nx*bounce,vz:vz-nz*bounce,impact};
}
