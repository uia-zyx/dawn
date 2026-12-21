import { hubAt, missionLeg } from "./expedition";
import { sample, seedKey } from "../engine/scenery";
import type { Point } from "../engine/types";

export type EncounterKind = "hearth" | "outlaws" | "abandoned";
export type Encounter = Point & { id:string; kind:EncounterKind; label:string; compass:number };
export type Dwelling = Point & { kind: "hearth" | "outlaws"; id:string; seated:boolean };
const names={
  hearth:["Стоянка путников","Костёр у просеки","Лесной привал","Сторожка связистов"],
  outlaws:["Люди у заслона","Дорожная застава","Кордон у объезда","Чужой пикет"],
  abandoned:["Забытая стоянка","Пустой привал","Старая дорожная будка","Оставленный пост"],
} as const;

export function planEncounters(seed:string,a:number,b:number,canPlace:(point:Point)=>boolean) {
  const salt=seedKey(seed);
  if(Math.abs(a)<=1&&Math.abs(b)<=1)return [];
  const plans:Encounter[]=[];
  for(let lane=0;lane<2;lane++){
    const roll=sample(salt,a,b,4101+lane);
    if(roll>(lane===0?.85:.66))continue;
    const mode=sample(salt,a,b,4106+lane);
    const kind:EncounterKind=mode<.47?"hearth":mode<.73?"outlaws":"abandoned";
    const start=hubAt(seed,a,b),end=hubAt(seed,a+Number(lane===0),b+Number(lane===1));
    const road=missionLeg(start,end);
    for(let i=0;i<12;i++){
      const t=.28+sample(salt,a+i*2,b+lane,4123+i)*.37;
      const p=road(t), q=road(t+.012), length=Math.hypot(q.x-p.x,q.z-p.z)||1;
      const direction=sample(salt,a,b,4119+lane)>.5?1:-1;
      const offset=direction*(15+sample(salt,a,b,4131+i*3+lane)*14);
      const mark={x:Math.floor(p.x-(q.z-p.z)*offset/length)+.5,z:Math.floor(p.z+(q.x-p.x)*offset/length)+.5};
      if(!canPlace(mark))continue;
      plans.push({...mark,id:"trail-camp:"+a+":"+b+":"+lane,kind,
        label:names[kind][Math.floor(sample(salt,a,b,4190+lane)*names[kind].length)],
        compass:Math.atan2(q.x-p.x,q.z-p.z)});
      break;
    }
  }
  return plans;
}

export function campVoice(kind:Dwelling["kind"], id:number):readonly [string,string] {
  return kind==="outlaws" ? ["Разбойник у заставы","Держись дороги, тогда разойдёмся. В нашем кругу без разрешения не стой. Здесь до ночи пережидают заражённых."]
    : id%3===0 ? ["Путница у костра","Мы ждём утро. Днём шли от пустой заправки, а ночью лучше не пересекать поле."]
      : id%3===1 ? ["Механик с трассы","Ничего не трогаем до рассвета. Если нужно передохнуть, здесь можно посидеть."]
      : ["Выживший у костра","Шоссе на восток ещё цело. Мы с дороги не уходим, пока не выйдет солнце."];
}
