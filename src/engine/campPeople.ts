import {voxelHead} from "../config/voxelPerson";
import {humanLook} from "../config/humanLook";
import { civilianLook } from "../config/polish";
import type { Survivor } from "./types";
import type { localBox } from "./models";

/** A separate pose keeps sitting independent from procedural walking cycles. */
export function paintSeated(s:Survivor, put:typeof localBox, furniture:typeof localBox){
  if(!s.dwelling)return;
  const person={...s,angle:Math.atan2(s.dwelling.x-s.x,s.dwelling.z-s.z)};
  const look=civilianLook(s.id);
  const c=(x:number,y:number,z:number,w:number,h:number,d:number,color:number)=>
    put(person,x,y,z,w,h,d,color);
  furniture(person,0,.27,-.15,.84,.29,.45,0x594735);
  furniture(person,0,.44,-.15,.9,.09,.49,0x866951);
  c(0,.71,-.12,.52,.52,.33,look.coat);
  c(0,.61,-.3,.42,.29,.17,look.gear);
  const head=humanLook(s.id);
  for(const piece of voxelHead({skin:head.skin,hair:head.hair,face:head.face,cut:head.haircut,
    cap:look.cap},true))
    c(piece.x,1.13+piece.y,-.06+piece.z,piece.w,piece.h,piece.d,piece.color);
  const pants=[0x4c4940,0x3e4850,0x645542][s.id%3];
  for(const sign of [-1,1]){
    c(sign*.15,.50,.23,.22,.21,.64,pants);
    c(sign*.17,.26,.49,.21,.43,.19,pants);
    c(sign*.17,.075,.57,.23,.15,.32,0x332c26);
    c(sign*.33,.79,.02,.17,.28,.22,look.coat);
    c(sign*.3,.67,.24,.14,.15,.33,look.coat);
    c(sign*.26,.67,.45,.14,.12,.17,0xc69067);
  }
}
