import { world as w } from "../engine/state";
import { canRescuePet, storyPetName } from "../config/petStory";
import { adoptDog,setPetWaiting,feedPet } from "./animals";
import { resumeGame } from "./session";
import { show,type Action } from "../ui/store";
import { save } from "./save";
import { notify } from "./hud";
import { dist } from "../engine/math";
import { keyLabel } from "../config/controls";
export function meetStoryPet() {
  const prior=w.pet;
  if(prior||w.survival)return;
  adoptDog(storyPetName);
  notify(storyPetName+" теперь с вами · "+keyLabel("KeyH")+" — питомец");
}
export function petMenu(back=resumeGame) {
  const dog=w.pet;
  if(!dog){notify("Пока у вас нет питомца");return back();}
  w.state="reading";
  const distance=dist(dog,w.player),near=distance<3&&!w.player.car&&w.floor===1&&!w.lift;
  const actions:Action[]=[
    [dog.waiting?"Позвать за собой":"Ждать здесь",()=>{
      const waiting=!dog.waiting;
      setPetWaiting(waiting);
      save();
      notify(waiting?dog.name+" ждёт здесь":dog.name+" идёт за вами");
      back();
    }],
  ];
  if(near){
    actions.push(["Погладить",()=>{
      notify(dog.name+" виляет хвостом");
      back();
    }]);
    if(dog.hp<100&&w.supplies.food>0)actions.push(["Поделиться пайком",()=>{
      if(feedPet()){save();notify(dog.name+" поел и восстановил силы");}
      back();
    }]);
  }
  actions.push(["Вернуться",back]);
  show("Питомец · "+dog.name,
    "Пёс из лагеря «Сосны». "+(dog.waiting?"Ждёт на месте.":distance>57?"Остался позади. Вернитесь к нему.":"Держится рядом с вами.")+
    "\nЗдоровье: "+Math.ceil(dog.hp)+" / 100"+
    (distance>3?"\nДо него: "+Math.ceil(distance)+" м.":"")+
    (dog.hp<100?"\nРядом можно поделиться пайком.":"")+
    "\nОтдать команду можно также через "+keyLabel("KeyH")+".",actions);
}
export function rescuePetEncounter(back:()=>void) {
  if(!canRescuePet(w.episode,w.survival,!!w.pet))return back();
  if(w.player.car||w.floor>1||w.lift){
    notify("Для встречи с псом выйдите на улицу пешком");
    return back();
  }
  w.state="reading";
  show("Следы на обочине",
    "Слышится короткий лай. Из-за укрытия выходит потрёпанный, но не заражённый пёс. На ошейнике бирка лагеря «Сосны»: Барс. Он узнаёт запах больничного браслета и осторожно подходит.",
    [["Взять Барса с собой",()=>{meetStoryPet();save();resumeGame();}],["Оставить пока",back]]);
}
export function petJournalActions(back:()=>void):Action[] {
  return w.pet?[["Питомец · "+w.pet.name,()=>petMenu(back)]]:
    canRescuePet(w.episode,w.survival,false)?[["Встреча на обочине · Барс",()=>rescuePetEncounter(back)]]:[];
}
