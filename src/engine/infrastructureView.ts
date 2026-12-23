import { lowPower,type VoxelBatch } from "./render";
import { infrastructureArt } from "./infrastructureArt";
import type { Cable } from "./infrastructurePlan";

export function drawCable(batch:VoxelBatch,{a,b}:Cable,thickness=.05,color=0x323839) {
  const x=b.x-a.x,z=b.z-a.z,y=b.y-a.y;
  const flat=Math.hypot(x,z), length=Math.hypot(flat,y);
  if(!flat||batch.count>=batch.capacity)return;
  const at=batch.count*16;
  batch.box((a.x+b.x)*.5,(a.y+b.y)*.5,(a.z+b.z)*.5,length+.02,
    thickness,thickness,color,Math.atan2(-z,x));
  const m=batch.matrices;
  m[at]=x*(1+.02/length);m[at+1]=y*(1+.02/length);m[at+2]=z*(1+.02/length);
  m[at+4]=-x/flat*y/length*thickness;
  m[at+5]=flat/length*thickness;
  m[at+6]=-z/flat*y/length*thickness;
}

export function drawInfrastructure(batch:VoxelBatch,type:string,x:number,z:number){
  for(const p of infrastructureArt(type,!lowPower,x,z))
    batch.box(x+p.x,p.y,z+p.z,p.w,p.h,p.d,p.color,p.angle,p.pitch,0,p.surface);
}
