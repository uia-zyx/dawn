import {announcePickup} from "./lootFeedback";
import {bearing,bookPages,dialFrequency,explorationCell,planDiscovery,titleOf,type Discovery} from "../config/exploration";
import {episodeActive} from "../config/episode";
import {atBuilding,elevation,terrain} from "../engine/region";
import {dynamic} from "../engine/render";
import {drawShortwave} from "../engine/shortwave";
import {world as w} from "../engine/state";
import type {Point} from "../engine/types";
import {dist} from "../engine/math";
import {show,type Action} from "../ui/store";
import {openFieldTask} from "./fieldTasks";
import {save} from "./save";
import {resumeGame} from "./session";
import {clearLine} from "./navigation";

const plans=new Map<string,Discovery|undefined>();
let genSeed="", indexed:Discovery[]|undefined, indexedSize=-1;
const known=new Set<string>(), destinations=new Map<string,Discovery[]>();
function indexDiscoveries(){
  const pages=w.discoveries;
  if(indexed===pages&&indexedSize===pages.length)return;
  indexed=pages;indexedSize=pages.length;known.clear();destinations.clear();
  for(const d of pages){
    known.add(d.id);
    if(d.kind==="book")continue;
    const k=Math.floor(d.destination.x/explorationCell)+":"+Math.floor(d.destination.z/explorationCell);
    const group=destinations.get(k)??[];
    group.push(d);destinations.set(k,group);
  }
}
function clear(p:Point){
  if(atBuilding(p,1.9))return false;
  const t=terrain(p.x,p.z);
  return t.edge>2.6&&!t.wet&&t.h<30&&!t.campPath&&t.road>4.8&&
    (!t.surface||["park","parkPath","plaza","courtyard"].includes(t.surface));
}
function nearDocuments(range:number,here=w.player){
  if(episodeActive(w.episode))return [];
  if(genSeed!==w.seed){genSeed=w.seed;plans.clear();}
  const x=Math.floor(here.x/explorationCell),z=Math.floor(here.z/explorationCell);
  indexDiscoveries();
  const found:{d:Discovery;read:boolean}[]=[];
  for(let a=x-1;a<=x+1;a++)for(let b=z-1;b<=z+1;b++){
    const key=a+":"+b;
    if(!plans.has(key))plans.set(key,planDiscovery(w.seed,a,b,clear));
    const d=plans.get(key);
    if(d&&dist(d,here)<range&&!known.has(d.id))found.push({d,read:false});
    for(const entity of destinations.get(key)??[])
      if(entity.state===0&&dist(entity.destination,here)<range)found.push({d:entity,read:true});
  }
  if(plans.size>65)for(const k of plans.keys()){
    const [a,b]=k.split(":").map(Number);
    if(Math.max(Math.abs(x-a),Math.abs(z-b))>3)plans.delete(k);
  }
  return found;
}
const material=(d:Discovery)=>d.kind==="book"?"Книга":"Записка";
const placeName=(d:Discovery)=>d.kind==="signal"?"приёмник на стойке":d.kind==="trail"?"размеченный указатель":"ящик под укрытием";
const trail=(d:Discovery)=>"Ориентир: "+placeName(d)+" · "+bearing(d,d.destination)+" · примерно "+Math.round(dist(d,d.destination))+" м от записки.";
function narrative(d:Discovery){
  if(d.kind==="book")return bookPages[d.variant%4][1];
  if(d.kind==="supply")return ["Под навесом остался ящик. Если заберёте запас, не забудьте: здесь ещё ждут семью с переправы.","Ящики с отметкой для фельдшера разнесли по дворам. Последний я оставил там, где он не намокнет.","Третий день ждём почтовую машину. Запас продержит одного, но мы договаривались делить его.","Если нас не найдёте, ящик не ищите у дороги. Мы переставили его под крышу."][d.variant]+ "\n\n"+trail(d);
  if(d.kind==="trail")return "На обороте схемы от руки: «Этот проход проверяли до ливня. Сравните метки на стойке, иначе старый путь уведёт в низину».\n\n"+trail(d);
  return "Запись дежурного: «Тест канала "+(dialFrequency(d.variant)/10).toFixed(1).replace(".",",")+" МГц. Не передавайте имён. Если услышите меня, сохраните запись».\n\n"+trail(d);
}
function discover(d:Discovery){
  w.state="reading";
  if(!w.discoveries.some(r=>r.id===d.id)&&w.discoveries.length<2048){
    w.discoveries.push({...d,destination:{...d.destination}});save();
  }
  show(material(d)+" · "+titleOf(d),narrative(d),[["Закрыть",resumeGame]]);
}
function resolve(d:Discovery,state:1|2,text:string){
  if(d.state!==0){resumeGame();return;}
  d.state=state;
  if(state===1&&d.kind==="supply"){w.supplies.bandages+=2;announcePickup([{id:"bandages",count:2}]);}
  if(state===1&&d.kind==="trail"){w.supplies.parts++;announcePickup([{id:"parts",count:1}]);}
  save();
  show(titleOf(d),text,[["Продолжить путь",resumeGame]]);
}
function inspect(d:Discovery){
  w.state="reading";
  if(d.kind==="signal")return openFieldTask({kind:"radio",title:"Полевой приёмник",
    frequency:dialFrequency(d.variant),clue:"Канал дежурного записан в полевой тетради. Настройте шкалу и прослушайте эфир."},()=>{
      show(titleOf(d),"После долгой паузы голос сообщает: «Мы оставили станцию, но записи всё ещё нужны тем, кто идёт следом».",
      [["Сохранить сообщение",()=>resolve(d,1,"Сообщение переписано в полевую тетрадь.")],
       ["Оставить запись в приёмнике",()=>resolve(d,2,"Запись доступна следующему путнику. Вы отметили сам канал.")]]);},resumeGame);
  const supply=d.kind==="supply";
  show(titleOf(d),supply?"В ящике два сухих бинта. Рядом место для записки тем, кто вернётся.":"Под свежей зарубкой есть старая отметка. Она подтверждает, что верхняя тропа обходит низину.",[
    [supply?"Забрать два бинта":"Проверить и отметить обход",()=>resolve(d,1,supply?"Вы забрали бинты и оставили записку.":"Безопасный обход описан в журнале. Из ящика под стойкой взята запасная деталь.")],
    [supply?"Оставить запас для семьи":"Записать как непроверенный путь",()=>resolve(d,2,supply?"Ящик остался под укрытием, а его место сохранено в журнале.":"Путь записан без отметки о безопасности.")],
    ["Отойти",resumeGame],
  ]);
}
export function nearbyExploration(){
  if(w.player.car||w.lift||w.floor!==1)return;
  const hit=nearDocuments(2.1).map(a=>({...a,p:a.read?a.d.destination:a.d}))
    .filter(a=>dist(a.p,w.player)<2.1&&clearLine(w.player,a.p,.05,1))
    .sort((a,b)=>dist(a.p,w.player)-dist(b.p,w.player))[0];
  if(!hit)return;
  const d=hit.d;
  return {label:hit.read?"ОСМОТРЕТЬ · "+placeName(d):"ПРОЧИТАТЬ · "+material(d),run:()=>hit.read?inspect(d):discover(d)};
}
export function explorationJournal(back:()=>void,page=0){
  w.state="reading";
  const count=w.discoveries.length;
  const list=w.discoveries.slice(Math.max(0,count-(page+1)*8),count-page*8).reverse();
  const pages=Math.max(1,Math.ceil(count/8));
  show("Полевая тетрадь",list.length?
    "Найденное: "+count+" · страница "+(page+1)+" / "+pages+". Здесь находятся тексты, ориентиры и принятые решения.":
    "Пока нет записей. Смотрите на столики, низкие ящики и укрытия. Подойдите к книге или записке и прочитайте её.",
    [...list.map((d):Action=>[titleOf(d)+(d.kind!=="book"?(d.state?" · завершено":" · наводка"):""),()=>{
      show(material(d)+" · "+titleOf(d),narrative(d)+(d.kind==="book"?"":d.state?
        "\n\nИтог: "+(d.state===1?"Проверено; результат сохранён.":"Место отмечено без изъятия или подтверждения."):
        "\nИз текущего района: "+bearing(w.player,d.destination)+" · около "+Math.max(5,Math.round(dist(w.player,d.destination)/5)*5)+" м."),
        [["В полевую тетрадь",()=>explorationJournal(back,page)]]);
    }]),...(page>0?[["Новые записи",()=>explorationJournal(back,page-1)] as Action]:[]),
    ...(page+1<pages?[["Более ранние записи",()=>explorationJournal(back,page+1)] as Action]:[]),["В журнал",back]]);
}
export function drawExplorationProps(){
  if(w.floor!==1)return;
  for(const {d,read} of nearDocuments(26)){
    const {x,z}=read?d.destination:d,y=elevation(x,z);
    if(read&&d.kind==="signal"){
      dynamic.box(x,y+.27,z,.11,.54,.10,0x504839);
      drawShortwave(x,z,.58,true);continue;
    }
    const book=!read&&d.kind==="book";
    if(read&&d.kind==="trail"){
      dynamic.box(x,y+.38,z,.12,.76,.10,0x554b36);
      dynamic.box(x,y+.66,z,.52,.16,.11,0x8c8170);
      dynamic.box(x,y+.66,z+.067,.19,.031,.023,0xb3a282);
      continue;
    }
    dynamic.box(x,y+.20,z,.74,.40,.57,0x51483c);
    dynamic.box(x,y+.415,z,.77,.056,.60,0x72614c);
    if(read){
      dynamic.box(x,y+.459,z,.34,.029,.21,0xadada5);
    }else{
      dynamic.box(x,y+.466,z,book?.43:.37,book?.09:.028,.37,book?0x5b463e:0xd9ccb0,.15);
      dynamic.box(x+.12,y+.48,z+.04,.08,.019,.212,book?0xbaad98:0x817767,.15);
    }
  }
}
