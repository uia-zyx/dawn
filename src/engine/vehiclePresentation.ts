import {dampChassis,interpolateVehicle,type ChassisPose,type VehiclePose} from "../config/vehicleMotion";
import type {Car} from "./types";
import {world} from "./state";

let last:VehiclePose|undefined, lastCar:Car|null=null, visual:Car|undefined, visualFor:Car|null=null;
let duration=0;
const sprung=new WeakMap<Car,{pose:ChassisPose;x:number;z:number;time:number}>();
function pose(car:Car):VehiclePose {
 return {x:car.x,z:car.z,angle:car.angle,vx:car.vx,vz:car.vz,steer:car.steer??0,wheel:car.wheel??0};
}
/** Called before every fixed step. Never write presentation state back into
 * the simulation; collision, saving, fuel and tire marks use the real car. */
export function rememberVehicleStep(){
 lastCar=world.player.car;
 last=lastCar?pose(lastCar):undefined;
}
export function resetVehiclePresentation(){
 last=undefined;lastCar=visualFor=null;visual=undefined;duration=0;
}
export function prepareVehicleFrame(alpha:number,dt:number){
 duration=Math.max(0,Math.min(.2,dt));
 const car=world.player.car;
 visualFor=car;visual=undefined;
 if(!car)return;
 // A large discontinuity is a respawn/teleport, not an interpolation.
 if(last&&car===lastCar&&Math.hypot(car.x-last.x,car.z-last.z)<2){
   visual={...car,...interpolateVehicle(last,pose(car),alpha)};
 }
}
/** Shared pose for hull, wheels, camera and the headlight. */
export function vehicleRenderPose(car:Car):Car {
 return visual&&car===visualFor&&world.player.car===car?visual:car;
}
export function sprungChassis(car:Car,at:Car,target:ChassisPose):ChassisPose{
 const old=sprung.get(car);
 const reset=!old||world.elapsed<old.time||world.elapsed-old.time>.45||
   Math.hypot(at.x-old.x,at.z-old.z)>5||world.state==="film";
 const value=reset?target:dampChassis(old.pose,target,duration);
 sprung.set(car,{pose:value,x:at.x,z:at.z,time:world.elapsed});
 return value;
}
/** A read-only pose for engine diagnostics/dev regression tests. */
export function vehicleChassisPose(car:Car){return sprung.get(car)?.pose;}
