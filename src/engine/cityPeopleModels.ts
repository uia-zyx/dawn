import {voxelHead} from "../config/voxelPerson";
import {humanLook} from "../config/humanLook";
import {civilianLook} from "../config/polish";
import type {Person} from "./types";
import type {localBox} from "./models";

/** An actual bench supports the body; incidental civilians don't spawn extra props. */
export function drawUrbanSeat(p:Person,put:typeof localBox){
  const c=civilianLook(p.outfit??0);
  const a=(x:number,y:number,z:number,w:number,h:number,d:number,color:number)=>put(p,x,y,z,w,h,d,color);
  const look=humanLook(p.outfit??0);
  a(0,.84,-.09,.49,.50,.31,c.coat);
  for(const piece of voxelHead({skin:look.skin,hair:look.hair,face:look.face,cut:look.haircut,
    cap:look.haircut===5?c.cap:undefined},true))
    a(piece.x,1.213+piece.y,-.06+piece.z,piece.w,piece.h,piece.d,piece.color);
  a(0,.74,-.27,.39,.27,.15,c.gear);
  for(const sign of [-1,1]){
    a(sign*.13,.60,.21,.23,.17,.56,0x44484c);
    a(sign*.143,.34,.47,.21,.43,.19,0x44484c);
    a(sign*.146,.079,.52,.225,.15,.29,0x302a27);
    a(sign*.293,.89,.02,.16,.28,.21,c.coat);
    a(sign*.255,.745,.205,.157,.13,.31,c.coat);
    a(sign*.229,.743,.39,.12,.099,.149,0xc79974);
  }
}
