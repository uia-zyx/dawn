import type {SurfaceFamily} from "../config/pbrSurfaces";
import {doorLeaf,doorLayout,doorPart,doorPosts} from "./doorGeometry";
import {doorProgress,doorSide,doorStyle,protectClosingDoor} from "./doorState";
import {VoxelBatch,camera} from "./render";
import {chunks} from "./world";
import {atBuilding,elevation} from "./region";
import {world} from "./state";
import type {Prop} from "./types";

type Box=(x:number,y:number,z:number,w:number,h:number,d:number,col:number,a?:number,pitch?:number,roll?:number,surface?:SurfaceFamily)=>void;
const palette={
  wood:{frame:0xc2aa85,edge:0x49382e,panel:0x77523c,trim:0x956e4e,handle:0xd9b57a},
  glass:{frame:0xd3c4a4,edge:0x39464a,panel:0x265865,trim:0x647e81,handle:0xe5ca89},
  steel:{frame:0xb1a78c,edge:0x39413d,panel:0x515e58,trim:0x718078,handle:0xe4c579},
};
function positioned(box:Box,anchor:{x:number;z:number;angle:number},u:number,y:number,v:number,w:number,h:number,d:number,color:number,surface:SurfaceFamily){
  const p=doorPart({...anchor,w,d},u,v);box(p.x,y,p.z,w,h,d,color,anchor.angle,0,0,surface);
}
/** Permanent frame remains when the door opens, unlike the old disappearing wall.
 * Threshold and directional entry paving are legible even from the overhead camera. */
export function drawDoorFrame(o:Prop,box:Box){
  const l=doorLayout(o),style=doorStyle(o),c=palette[style];
  const base={x:o.x,z:o.z,angle:l.angle};
  const b=(u:number,y:number,v:number,w:number,h:number,d:number,col:number,s:SurfaceFamily="concrete")=>positioned(box,base,u,y,v,w,h,d,col,s);
  for(const p of doorPosts(o)){
    box(p.x,l.height/2,p.z,p.w,l.height,p.d,c.edge,p.angle,0,0,"paintedMetal");
    box(p.x,l.height/2,p.z,p.w*.70,l.height,p.d+.026,c.frame,p.angle,0,0,"paintedMetal");
  }
  b(0,l.height+.085,0,l.span,.17,l.depth+.13,c.frame);
  const above=o.height-(l.height+.17);
  if(above>.03)b(0,l.height+.17+above*.5,0,l.span,above,l.depth,o.color);
  b(0,.045,0,l.span,.09,l.depth+.34,c.edge,"stone");
  b(0,.097,0,l.span-.17,.04,l.depth+.36,c.handle,"stone");
  const side=doorSide(o)*(l.horizontal?1:-1);
  // A short stoop and contrasting brass/stone entry stripe outside the wall.
  b(0,.041,side*(l.depth/2+.37),l.span+.20,.083,.69,c.frame,"stone");
  b(0,.089,side*(l.depth/2+.62),l.span-.05,.024,.10,c.edge,"concrete");
  for(const s of [-1,1])b(s*(l.span/2-.17),.10,side*(l.depth/2+.40),.10,.024,.40,c.handle,"stone");
}
export function drawDoorLeaf(o:Prop,box:Box,progress=doorProgress(o)){
  const l=doorLayout(o),style=doorStyle(o),c=palette[style],leaf=doorLeaf(o,doorSide(o),progress);
  const H=l.height-.04,W=leaf.w,T=leaf.d;
  const b=(u:number,y:number,v:number,w:number,h:number,d:number,col:number,s:SurfaceFamily)=>positioned(box,leaf,u,y,v,w,h,d,col,s);
  const body:SurfaceFamily=style==="wood"?"wood":"paintedMetal";
  b(0,H/2+.02,0,W,H,T,c.edge,body);
  b(0,H/2+.02,0,W-.17,H-.16,T+.012,c.panel,body);
  if(style==="glass"){
    b(0,H*.63,0,W-.31,H*.53,T+.029,0x457382,"glass");
    b(0,H*.76,0,W-.37,H*.18,T+.039,0x84a4a8,"glass");
    b(0,H*.38,0,W-.20,.06,T+.054,c.trim,"paintedMetal");
    b(0,H*.59,0,.065,H*.61,T+.055,c.trim,"paintedMetal");
  }else if(style==="wood"){
    for(const y of [.51,1.58]){
      b(0,y,0,W-.31,.65,T+.027,c.trim,body);
      b(0,y,0,W-.43,.53,T+.036,c.panel,body);
    }
  }else{
    for(const y of [.30,1.12,1.93])b(0,y,0,W-.11,.07,T+.042,c.trim,"metal");
    b(.03,1.70,0,.32,.16,T+.038,0x939d92,"metal");
  }
  // Contrasting handles protrude on both faces and the leaf keeps its same
  // hinge, collision width and pivot at every stage of the swing.
  const h=W/2-.19;
  for(const s of [-1,1]){
    b(h,1.02,s*.085,.12,.19,.065,c.edge,"paintedMetal");
    b(h-.08,1.05,s*.14,.22,.07,.095,c.handle,"metal");
    for(const y of [.34,H-.29])b(-W/2+.03,y,s*.081,.13,.11,.06,c.handle,"metal");
  }
  if(o.hp<o.maxHp*.5)b(-W*.14,.55,0,.19,.26,T+.067,0x645044,"wood");
}

let leaves:VoxelBatch|undefined;
export function hideDoors(){leaves?.mesh.setEnabled(false);}
export function renderDoors(){
  if(!leaves){leaves=new VoxelBatch(3000);leaves.mesh.name="animated-door-leaves";}
  leaves.begin();
  const active=world.floor>1?atBuilding(world.player):undefined;
  const p=world.player;
  for(const chunk of chunks.values()){
    if(!chunk.batch?.mesh.isEnabled())continue;
    for(const o of chunk.objects){
      if(o.type!=="door"||o.hp<=0||
        Math.abs(o.x-p.x)>camera.orthoRight!+13||Math.abs(o.z-p.z)>camera.orthoTop!*1.42+17)continue;
      if(active&&Math.max(Math.abs(o.x-active.x),Math.abs(o.z-active.z))<=active.radius)continue;
      leaves.offset=elevation(o.x,o.z);
      drawDoorLeaf(o,(...args)=>leaves!.box(...args),protectClosingDoor(o));
    }
  }
  leaves.end();
}
