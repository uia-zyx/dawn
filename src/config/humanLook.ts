import { sample } from "../engine/scenery";
const skin=[0xd4a079,0xbd8968,0x96674f,0xb87c5b,0x7d5140,0xe1b68e,0xab7b61];
const hair=[0x302a25,0x47352c,0x624737,0x312c29,0x6a645b,0x815b3a];
const fabric=[0x41464a,0x435262,0x535147,0x50443e,0x535b4d,0x4c4a51];
const boots=[0x272925,0x372c26,0x332f2c,0x252731];
const styles=["jacket","shirt","hoodie","workwear","coat","knit"] as const;
export function humanLook(id:number,player=false){
  const rand=(lane:number)=>sample(73147,id,0,lane);
  const choose=<T>(values:readonly T[],lane:number)=>values[Math.floor(rand(lane)*values.length)];
  return {
    skin:player?0xd4a079:choose(skin,1),
    hair:player?0x3f3028:choose(hair,2),
    pants:player?0x344256:choose(fabric,3),
    boots:player?0x272925:choose(boots,4),
    style:player?"jacket" as const:choose(styles,5),
    haircut:player?1:Math.floor(rand(6)*6),
    build:player?1:.88+rand(7)*.21,
    face:player?.97:.84+rand(8)*.26,
    beard:!player&&rand(9)>.73,
    bag:player||rand(10)>.64,
  };
}
