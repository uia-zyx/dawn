import type { Point } from "./types";
import type { AuthoredProp } from "./authoredDistrict";
type RoomSlot=Omit<AuthoredProp,"x"|"z">&{side:number;row:number};
const fixture=(type:string,side:number,row:number,w:number,d:number,height:number,color:number):RoomSlot=>
  ({type,side,row,w,d,height,color});
// Designed room wings. The central quest marker, main door, and stairs
// are deliberately kept open, even when the host building is small.
const rooms:Record<number,RoomSlot[]>={
  1:[fixture("repairBench",-.64,.72,2.1,1.0,1.25,0x806047),fixture("supplyShelf",.67,.75,1.6,.65,1.9,0x6a7160)],
  2:[fixture("medicalCabinet",-.62,.76,1.7,.64,1.85,0xb6b8a6),fixture("aidTrolley",.65,.72,1.45,.75,1.1,0x91998f)],
  3:[fixture("relayConsole",-.62,.74,2.15,.85,1.43,0x596a64),fixture("batteryRack",.66,.74,1.8,.72,1.6,0x6d6b5d)],
  5:[fixture("supplyShelf",-.64,.73,1.9,.7,1.9,0x5e6550),fixture("aidTrolley",.66,.72,1.5,.75,1.1,0x949b8e)],
  8:[fixture("documentDesk",-.63,.72,2.0,.95,1.15,0x826b52),fixture("supplyShelf",.67,.76,1.85,.7,1.9,0x666d66)],
  11:[fixture("relayConsole",-.62,.76,2.15,.85,1.43,0x5d7979),fixture("medicalCabinet",.66,.75,1.65,.66,1.85,0xaab3ac)],
};
export function authoredRoom(site:Point&{radius:number},quest:number):AuthoredProp[]{
  return (rooms[quest]??[]).map(({side,row,...rest})=>({
    ...rest,x:site.x+side*site.radius,z:site.z+row*site.radius,
  })).filter(p=>{
    // The existing stair system switches between x = -2.8 and -1.25m with
    // approaches just beyond z = 0 and 4. Reserve that volume on floor 1.
    const overlapsStair=[-2.8,-1.25].some(l=>Math.abs(p.x-site.x-l)<p.w*.5+1.02&&
      p.z-site.z+p.d*.5>-.9&&p.z-site.z-p.d*.5<5.4);
    return !overlapsStair&&Math.abs(p.x-site.x)-p.w*.5>=1.8&&
    Math.abs(p.x-site.x)+p.w*.5<=site.radius-.5&&
    Math.abs(p.z-site.z)+p.d*.5<=site.radius-.5;
  });
}
