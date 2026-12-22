import {cameraRatio,screenToGroundZ} from "./cameraView";
export type Position3={x:number;y:number;z:number};
type CameraView=Position3&{right:number;top:number};
export function birdScreenOffset(camera:CameraView,screenX:number,screenY:number,bird:Position3){
  // Inverse of the orthographic aim projection, but at the bird's actual
  // altitude, not the ground plane. Values are in screen-oriented metres.
  const cursorX=camera.x+screenX*camera.right;
  const cursorZ=camera.z-(camera.y-bird.y)*cameraRatio+screenY*camera.top*screenToGroundZ;
  return {x:bird.x-cursorX,y:(bird.z-cursorZ)/screenToGroundZ};
}
export function shotDirection(origin:Position3,target:Position3,spreadX=0,spreadY=0){
  const x=target.x-origin.x,y=target.y-origin.y,z=target.z-origin.z;
  const yaw=Math.atan2(x,z)+spreadX,pitch=Math.atan2(y,Math.hypot(x,z))+spreadY;
  return {x:Math.sin(yaw)*Math.cos(pitch),y:Math.sin(pitch),z:Math.cos(yaw)*Math.cos(pitch)};
}
export function raySphere(origin:Position3,dir:Position3,target:Position3,radius:number,range:number){
  const x=target.x-origin.x,y=target.y-origin.y,z=target.z-origin.z;
  const along=x*dir.x+y*dir.y+z*dir.z;
  const perp=x*x+y*y+z*z-along*along;
  if(along<=0||perp>radius*radius)return undefined;
  const hit=Math.max(0,along-Math.sqrt(Math.max(0,radius*radius-perp)));
  return hit<=range?hit:undefined;
}
/** Gravity and air drag are local to the hit bird; no physics engine needed. */
export function fallBird(height:number,velocity:number,dt:number){
  const downward=velocity-9.81*dt;
  const next=height+velocity*dt-.5*9.81*dt*dt;
  return next<=.02?{height:.02,velocity:0}:{height:next,velocity:downward};
}
