import { bandProfile, bandStance, combatKey, permissionKey, retaliationKey, warningKey } from "../config/bands";
import { collected } from "../engine/world";
import { world as w } from "../engine/state";
import type { Survivor } from "../engine/types";
import { show, type Action } from "../ui/store";
import { notify } from "./hud";
import { save } from "./save";
import { resumeGame } from "./session";

export const isBandMember=(s:Survivor)=>s.dwelling?.kind==="outlaws";
export function angerBand(id:string,attacked=false) {
  const first=!collected.has(combatKey(id));
  collected.delete(permissionKey(id));
  collected.add(combatKey(id));
  if(attacked)collected.add(retaliationKey(id));
  for(const s of w.people)if(s.dwelling?.id===id&&s.hp>0){
    s.hostile=true;
    s.follow=false;
    s.escort=undefined;
  }
  if(first)notify(bandProfile(id).name.toUpperCase()+" · ОТКРЫЛИ ОГОНЬ");
}
function truce(id:string) {
  collected.delete(combatKey(id));
  collected.delete(warningKey(id));
  collected.add(permissionKey(id));
  for(const s of w.people)if(s.dwelling?.id===id)s.hostile=false;
}
export function speakBand(s:Survivor,topic?:string) {
  const id=s.dwelling?.id;
  if(!id)return;
  w.state="reading";
  const branch=bandProfile(id), stance=bandStance(collected,id,s.hostile);
  const actions:Action[]=[];
  const out=()=>{save();resumeGame();};
  const description=topic??(
    stance==="agreed"?"Мы договорились. Проходи."
    : stance==="hostile"?"Не подходи ближе. Говори, зачем пришёл."
    : stance==="warned"?"Предупреждаю последний раз. Если передумал, ещё можешь уйти."
    : branch.patrolling?"Мы здесь пережидаем заражённых. Остановись. Что тебе нужно?"
    :"Через наш пост просто так не ходят. Можно договориться, а можно обойти.");
  if(stance==="neutral"||stance==="warned"||stance==="agreed")
    actions.push(["Спросить о безопасном пути",()=>speakBand(s,branch.aside)]);
  if((stance==="neutral"||stance==="warned"||stance==="hostile")
      &&!collected.has(retaliationKey(id))&&w.supplies[branch.deal]>0){
    actions.push([stance==="hostile"?"Предложить перемирие · "+branch.price
      :"Договориться о проходе · "+branch.price,()=>{
      w.supplies[branch.deal]--;
      truce(id);
      save();
      speakBand(s,"Договорились. Наши тебя не тронут, если ты не нападёшь первым.");
    }]);
  }
  if(stance==="neutral"||stance==="warned"||stance==="agreed")
    actions.push([stance==="warned"?"Снова угрожать":"Пригрозить",()=>{
      if(stance==="warned"){
        angerBand(id);
        out();
      }else{
        collected.delete(permissionKey(id));
        collected.add(warningKey(id));
        save();
        speakBand(s,"Это последнее предупреждение. Уходи сейчас или договаривайся.");
      }
    }]);
  show(branch.name+" · "+Math.ceil(s.hp)+" ОЗ",description,[...actions,
    [stance==="agreed"?"Продолжить путь":"Уйти без драки",out]]);
}
