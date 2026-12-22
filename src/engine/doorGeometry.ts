import type { Point } from "./types";

/** Door generation and hinge math are shared between the renderer and collisions.
 * The original fractional-radius loop never produced i=0, sealing odd-radius houses. */
export function wallSegments(radius:number,sideWall:boolean,entrance:boolean){
  const parts:{along:number;span:number;type:"door"|"window"|"wall"}[]=[];
  for(let i=-radius/2;i<=radius/2;i++){
    if(sideWall&&Math.abs(i)>=radius/2)continue;
    const a=2*i-1,b=2*i+1;
    const type=sideWall?(i%2?"window":"wall"):(i%2===0?"window":"wall");
    if(!entrance||b<=-1||a>=1){parts.push({along:2*i,span:2,type});continue;}
    if(a<-1)parts.push({along:(a-1)/2,span:-1-a,type});
    if(b>1)parts.push({along:(1+b)/2,span:b-1,type});
  }
  if(entrance)parts.push({along:0,span:2,type:"door"});
  return parts;
}
export type DoorStyle="wood"|"glass"|"steel";
type DoorSize=Point&{w:number;d:number;height:number};
export const doorDuration=.55;
export const openAngle=Math.PI*.5;
export type DoorPose=Point&{angle:number;w:number;d:number};
export function easedDoor(t:number){const a=Math.max(0,Math.min(1,t));return a*a*(3-2*a);}
export function doorLayout(o:DoorSize){
  const horizontal=o.w>=o.d,span=Math.max(o.w,o.d),depth=Math.min(o.w,o.d);
  const post=Math.min(.13,span*.08),leaf=Math.max(.15,span-2*post-.035);
  return {horizontal,span,depth,post,leaf,height:Math.min(2.34,o.height-.15),angle:horizontal?0:-Math.PI/2};
}
function at(o:Point,angle:number,u:number,v:number):Point{
  const c=Math.cos(angle),s=Math.sin(angle);return{x:o.x+u*c+v*s,z:o.z-u*s+v*c};
}
export function doorLeaf(o:DoorSize,side:number,progress:number):DoorPose{
  const a=doorLayout(o),hinge=at(o,a.angle,-a.span/2+a.post+.0175,0);
  const angle=a.angle+(a.horizontal?side:-side)*openAngle*progress;
  return {...at(hinge,angle,a.leaf/2,0),angle,w:a.leaf,d:.13};
}
export function doorPosts(o:DoorSize):DoorPose[]{
  const a=doorLayout(o);
  return [-1,1].map(s=>({...at(o,a.angle,s*(a.span/2-a.post/2),0),angle:a.angle,w:a.post,d:a.depth+.10}));
}
export function doorPart(o:DoorPose,u:number,v:number){return at(o,o.angle,u,v);}
export function doorOverlap(o:DoorPose,p:Point,r:number){
  const dx=p.x-o.x,dz=p.z-o.z,c=Math.cos(o.angle),s=Math.sin(o.angle);
  const u=Math.max(0,Math.abs(dx*c-dz*s)-o.w/2),v=Math.max(0,Math.abs(dx*s+dz*c)-o.d/2);
  return u*u+v*v<r*r;
}
export function doorBlocks(o:DoorSize,side:number,progress:number,p:Point,r:number){
  return doorOverlap(doorLeaf(o,side,progress),p,r)||doorPosts(o).some(q=>doorOverlap(q,p,r));
}
/** Sample the remaining swept arc conservatively; the added margin covers
 * the maximum spacing between these samples, even at the leaf's free end. */
export function doorSweepOccupied(o:DoorSize,side:number,progress:number,p:Point,r:number){
  const steps=Math.max(1,Math.ceil(progress*14));
  for(let i=0;i<=steps;i++)if(doorOverlap(doorLeaf(o,side,progress*i/steps),p,r+.12))return true;
  return false;
}
