import {sample,seedKey} from "../engine/scenery";
import type {Point} from "../engine/types";

export const explorationCell=58;
export const directions=["юг","юго-восток","восток","северо-восток","север","северо-запад","запад","юго-запад"] as const;
export function bearing(from:Point,to:Point){
  const n=Math.round(Math.atan2(to.x-from.x,to.z-from.z)*4/Math.PI);
  return directions[(n+8)%8];
}
export type DiscoveryKind="book"|"supply"|"signal"|"trail";
export type Discovery=Point&{id:string;kind:DiscoveryKind;variant:number;destination:Point;state:0|1|2};
export const bookPages=[
  ["Книга «Сады Североречья»","В старых дворах яблони сажали с северной стороны. Дети договаривались: первое яблоко остаётся на ветке для того, кто вернётся позже всех."],
  ["Книга «Последний трамвай»","Водитель оставлял в кабине два билета: один на обратный путь, второй для пассажира, который не успел купить свой. Последняя запись обрывается на названии конечной."],
  ["Сборник «Письма с реки»","К утру лёд унёс мостки. Мать записала новый путь на обороте письма, не забыв нарисовать дом, у которого можно попросить кипятку."],
  ["Книга «Птицы пустых полей»","Почему они садятся на тот же провод? Потому что ветер там такой же, как вчера. Даже когда для нас вчерашнего дня больше нет."],
] as const;
export const fieldTitles={supply:"Чужой запас",signal:"Голос на короткой волне",trail:"Старая тропа"} as const;
export const dialFrequency=(v:number)=>[917,943,969,1013][v%4];
export const titleOf=(d:Discovery)=>d.kind==="book"?bookPages[d.variant%bookPages.length][0]:fieldTitles[d.kind];

export function planDiscovery(seed:string,a:number,b:number,clear:(p:Point)=>boolean):Discovery|undefined{
  const salt=seedKey(seed);
  if(sample(salt,a,b,5341)>.55)return;
  const variant=Math.floor(sample(salt,a,b,5342)*4);
  const kind=(["book","supply","signal","trail"] as const)[Math.floor(sample(salt,a,b,5343)*4)];
  for(let i=0;i<5;i++){
    const p={x:Math.floor((a+.18+.64*sample(salt,a,b,5353+i*2))*explorationCell)+.5,
      z:Math.floor((b+.18+.64*sample(salt,a,b,5354+i*2))*explorationCell)+.5};
    if(!clear(p))continue;
    if(kind==="book")return {...p,destination:p,id:a+":"+b,kind,variant,state:0};
    for(let j=0;j<8;j++){
      const angle=(j+variant*.53)*Math.PI/4,length=16+((i+j+variant)%4)*3;
      const destination={x:Math.floor(p.x+length*Math.sin(angle))+.5,z:Math.floor(p.z+length*Math.cos(angle))+.5};
      if(clear(destination))return {...p,destination,id:a+":"+b,kind,variant,state:0};
    }
  }
}
