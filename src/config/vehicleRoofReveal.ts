import {cameraRatio} from './cameraView';
import {vehicleHull,type Box2,type HullSource} from './vehicleSweep';
import type {VehicleStyle} from './offroad';

// A roof plane is shifted toward the top of the orthographic screen by
// height * cameraRatio. Use the actual rotated vehicle hull rather than a
// centre point; the short sedan, pickup and van have different silhouettes.
export type VehicleRoofView={hull:Box2;base:number;top:number};
export const vehicleRoofView=(car:HullSource&{style?:VehicleStyle},base:number):VehicleRoofView=>({
 hull:vehicleHull(car),base,top:car.style==='van'?2.16:car.style==='pickup'?1.85:1.71,
});
export type RoofPlane={x:number;z:number;halfW:number;halfD:number;height:number;peak?:number};
export function roofObscuresVehicle(view:VehicleRoofView,roof:RoofPlane){
 const a=view.hull;
 if(roof.height+(roof.peak??0)<=view.base+.45||a.z>=roof.z)return false;
 const nearShift=(roof.height-view.base-view.top)*cameraRatio;
 const farShift=(roof.height+(roof.peak??0)-view.base-.45)*cameraRatio;
 const bZ=roof.z-(nearShift+farShift)*.5,bD=roof.halfD+(farShift-nearShift)*.5;
 const dx=roof.x-a.x,dz=bZ-a.z,c=Math.cos(a.angle),s=Math.sin(a.angle),ac=Math.abs(c),as=Math.abs(s);
 // Four separating axes: projected AABB roof versus oriented hull. AABB-only
 // testing incorrectly hides a roof at the empty corners of a diagonal car.
 return Math.abs(dx)<roof.halfW+a.halfW*ac+a.halfD*as&&
   Math.abs(dz)<bD+a.halfW*as+a.halfD*ac&&
   Math.abs(dx*c-dz*s)<a.halfW+roof.halfW*ac+bD*as&&
   Math.abs(dx*s+dz*c)<a.halfD+roof.halfW*as+bD*ac;
}
