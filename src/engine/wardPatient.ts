import {voxelHead} from "../config/voxelPerson";
import {humanLook} from "../config/humanLook";
import type {campWard} from "../config/filmBlocking";
import {dynamic} from "./render";
type P={x:number;y:number;z:number};
const point=(x:number,y:number,z:number):P=>({x,y,z});
const blend=(a:P,b:P,t:number):P=>point(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t,a.z+(b.z-a.z)*t);

/** One articulated half-body. The hips stay on the cot, while torso, neck,
 * head and shoulders share a pivot. Hands support the patient's weight.
 * In the reclined pose, the face faces the ceiling instead of the sheet. */
export function drawWardPatient(pose:ReturnType<typeof campWard>,time:number,reduced:boolean){
  const pitch=pose.patientPitch,c=Math.cos(pitch),s=Math.sin(pitch);
  const breath=reduced?0:.012*Math.sin(time*2.7)*(1-.35*pose.sit);
  const y=pose.patientHipY+breath,z=pose.patientHipZ;
  const transform=(x:number,dy:number,dz:number)=>point(x,y+dy*c-dz*s,z+dy*s+dz*c);
  const box=dynamic.box.bind(dynamic);
  const part=(x:number,dy:number,dz:number,w:number,h:number,d:number,col:number,skin=false)=>
    {const p=transform(x,dy,dz);box(p.x,p.y,p.z,w,h,d,col,0,pitch,0,skin?"plastic":"fabric");};
  const link=(a:P,b:P,w:number,d:number,col:number)=>{
    const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,l=Math.hypot(dx,dy,dz);
    if(l<.001)return;
    const m=blend(a,b,.5);
    box(m.x,m.y,m.z,w,l+.035,d,col,0,Math.asin(dz/l),Math.atan2(-dx,dy),"fabric");
  };
  const look=humanLook(6,true),skin=look.skin,shirt=0x779c9e;
  part(0,.15,0,.47,.29,.26,shirt);
  part(0,.41,0,.53,.34,.29,shirt);
  part(0,.58,.004,.26,.055,.18,0xa0b9b4);
  part(0,.62,.01,.15,.13,.15,skin,true);
  part(.14,.41,.154,.13,.086,.013,0xb5c6b8);
  for(const p of voxelHead({skin,hair:look.hair,cut:look.haircut,face:look.face},true)){
    // Eyelids replace the visible eyes rather than placing an opaque sheet
    // in front of the patient's face.
    const eye=p.color===0x303435;
    part(p.x,.83+p.y,p.z,p.w,eye&&!pose.eyesOpen?.008:p.h,p.d,p.color,p.skin);
  }
  for(const side of [-1,1]){
    const shoulder=transform(side*.275,.48,.015);
    const restElbow=transform(side*.35,.27,.11);
    const restHand=point(side*.43,.93,-.03);
    const elbow=blend(restElbow,point(side*.40,1.10,-.04),pose.sit);
    const hand=blend(restHand,point(side*.45,.955,.32),pose.sit);
    link(shoulder,elbow,.151,.153,shirt);
    link(elbow,hand,.131,.135,0x6a8e91);
    box(hand.x,hand.y,hand.z,.123,.085,.185,skin,0,-.08,side*.08,"plastic");
    // A bandage around the left wrist moves with the arm, not through the bed.
    if(side<0){
      const wrist=blend(elbow,hand,.84);
      box(wrist.x,wrist.y,wrist.z,.139,.075,.137,0xe5e1c9,0,-.12,0,"fabric");
    }
  }
}
