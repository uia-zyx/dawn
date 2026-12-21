import type { VoxelBatch } from "./render";
import { crossarmHeight, lineInsulators, poleHeight, poleWidth, type Cable } from "./infrastructurePlan";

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
  const block=(dx:number,y:number,dz:number,w:number,h:number,d:number,color:number)=>
    batch.box(x+dx,y,z+dz,w,h,d,color);
  if(type==="infraPole"){
    block(0,.13,0,.76,.26,.76,0x848582);
    block(0,poleHeight*.5,0,poleWidth,poleHeight,poleWidth,0x65645f);
    block(0,crossarmHeight-.105,0,1.98,.125,.23,0x424744);
    for(const dx of lineInsulators)block(dx,crossarmHeight+.01,0,.14,.23,.14,0xb7af8c);
    return;
  }
  if(type==="infraCell"||type==="infraRadio"){
    const radio=type==="infraRadio",h=radio?15.7:12.4,color=radio?0x9b5140:0x656e71;
    block(0,.22,0,2.1,.44,2.1,0x8c8981);
    for(const side of [-.62,.62])for(const direction of [-.62,.62])
      block(side,h*.5,direction,.12,h,.12,color);
    for(let i=1;i<=8;i++){
      const y=h*i/8;
      block(0,y,0,1.37,.11,1.37,i%2?0xa2aca6:color);
      if(i<8)for(const zSide of [-.62,.62])drawCable(batch,
        {a:{x:x-.61,z:z+zSide,y},b:{x:x+.61,z:z+zSide,y:y+h/8}},.083,color);
    }
    block(0,h+.76,0,.12,1.53,.12,0x504941);
    block(0,h+1.55,0,.22,.21,.23,0xf98459);
    for(const side of [-1,1]){
      block(side*.96,h-.92,0,.23,1.85,.29,radio?0xb7c0b9:0xe1e1cf);
      if(radio){
        block(side*1.23,h-3,0,.31,1.13,1.17,0xe2d9bf);
        block(side*1.42,h-3,0,.15,.65,.71,0xbcbdaf);
      }
    }
    return;
  }
  if(type==="infraWater"){
    for(const dx of [-.62,.62])for(const dz of [-.62,.62])block(dx,1.76,dz,.16,3.52,.16,0x686b5d);
    block(0,3.86,0,2.2,1.28,1.85,0x72817e);
    block(0,4.52,0,2.46,.17,2.03,0x909e91);
    block(0,3.34,0,2.42,.09,2,0x586863);
    block(0,1.65,0,.15,3.25,.17,0x7d6a53);
    return;
  }
  if(type==="infraWindsock"){
    block(0,2.1,0,.13,4.2,.13,0x7d8480);
    for(let i=0;i<5;i++){
      const rim=.44-i*.066;
      block(.29+i*.28,4.16-i*.04,0,.29,rim,rim,i%2?0xa9a594:0x9b563f);
    }
    return;
  }
  if(type==="infraBoard"){
    for(const dx of [-.47,.47])block(dx,.62,0,.11,1.24,.11,0x615347);
    block(0,1.35,0,1.38,.63,.11,0x665647);
    for(let i=0;i<3;i++) block(0,1.18+i*.149,.066,1.16,.045,.02,0xc0ad8e);
  }
}
