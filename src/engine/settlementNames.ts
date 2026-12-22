import { sample } from "./scenery";

const towns=["Лесогорск","Белоречье","Приозёрный","Каменск","Заречный","Реченск","Новые Ключи","Красный Бор","Светлогорск"];
const villages=["Заречье","Липовка","Клинцы","Моховое","Ильинка","Тихоновка","Каменка","Еловая"];
const terrainNames=["у Старого Тракта","у Сосновых Озёр","на Белой","у Дальних Лугов","на Липовой","за Берёзовым Логом","у Ключей"];
const axis=(n:number,p:string,m:string)=>n===0?"0":(n>0?p:m)+Math.abs(n).toString(36).toUpperCase();
export function settlementName(seed:number,a:number,b:number,kind:"town"|"village"){
  const pool=kind==="town"?towns:villages;
  const stem=pool[Math.floor(sample(seed,a,b,kind==="town"?6702:350)*pool.length)];
  const by=terrainNames[Math.floor(sample(seed,a*17+b,b*23-a,9917)*terrainNames.length)];
  // Full names, including the permanent sector address, stay unique without
  // a mutable global name registry or any order-dependent streaming state.
  return stem+" "+by+" · "+(kind==="town"?"Г":"С")+axis(a,"В","З")+axis(b,"Ю","С");
}
