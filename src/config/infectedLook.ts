import { sample } from "../engine/scenery";
import { scaleColor } from "./polish";
import type { Person } from "../engine/types";

const looks = [
  { outfit:"office", coat:0x555869, pants:0x353c49, shirt:0xcdc0a3, marks:0x857a66 },
  { outfit:"mechanic", coat:0x76684b, pants:0x4a4b41, shirt:0x9b9973, marks:0xb19059 },
  { outfit:"medic", coat:0xb6b8a5, pants:0x69746d, shirt:0x88978c, marks:0x858b81 },
  { outfit:"denim", coat:0x566d7e, pants:0x4c5664, shirt:0x978a74, marks:0x8c9498 },
  { outfit:"hoodie", coat:0x807367, pants:0x485156, shirt:0x70695e, marks:0x968577 },
  { outfit:"coats", coat:0x785950, pants:0x53504b, shirt:0x929280, marks:0x987567 },
  { outfit:"roadwork", coat:0x6f775e, pants:0x565947, shirt:0x99977c, marks:0xa3945a },
  { outfit:"plaid", coat:0x736d7c, pants:0x465251, shirt:0xaba194, marks:0x92899a },
] as const;
const skins=[0xc4a08c,0xaf8b77,0x927361,0x7d6255,0xd0b7a3,0xba9d85,0xa9806e];
const hairs=[0x302a29,0x514139,0x696159,0x908176,0x463631,0x786052,0x302924];

export function infectedSeed(person: Pick<Person,"x"|"z"|"type"|"outfit"|"appearanceSeed">) {
  return person.appearanceSeed ?? Math.floor(sample(0x581bf8a3,person.x,person.z,(person.outfit??0)+
      (person.type === "tank" ? 11 : person.type === "runner" ? 21 : 0)) * 0x100000000);
}

export function infectedLook(seed:number, type?:string) {
  const r=(lane:number)=>sample(seed,0,0,lane);
  const clothes=looks[Math.floor(r(0)*looks.length)], variation=.85+r(1)*.25;
  return {
    ...clothes,
    coat:scaleColor(clothes.coat,variation),
    pants:scaleColor(clothes.pants,.9+r(2)*.19),
    skin:skins[Math.floor(r(3)*skins.length)],
    hair:hairs[Math.floor(r(4)*hairs.length)],
    cut:Math.floor(r(5)*6),
    height:.92+r(6)*.14+(type==="tank"?.08:type==="runner"?-.025:0),
    build:.86+r(7)*.23+(type==="tank"?.14:0),
    side:r(8)>.5?1:-1,
    gait:r(9)*Math.PI*2,
    wear:r(10),
    boot:r(11)>.5?0x3e3732:0x414044,
    reach:.24+r(12)*.17+(type==="runner"?.10:0),
  };
}
