/** Item artwork and labels describe actual game resources, never fictitious capacity. */
export type ItemId = "pack"|"crate"|"food"|"water"|"bandages"|"med"|"parts"|"fuel"|"fuelStock"|"wood"|"molotov"|"fish"|"rawWater"|"flashlight"|"ammo"|"shotgunAmmo"|"rifleAmmo"|"arrows"|"bolts"|"pistolAmmo";
type ItemInfo = { name:string; hint:string; color:string };
export const inventoryItems:Record<ItemId,ItemInfo> = {
  pack:{name:"Рюкзак",hint:"Полевое снаряжение",color:"#ab9567"},
  crate:{name:"Ящик с припасами",hint:"Содержимое можно взять по отдельности",color:"#a17d51"},
  food:{name:"Паёк",hint:"+45% сытости",color:"#bca779"},
  water:{name:"Питьевая вода",hint:"+50% запаса воды",color:"#7cb9cf"},
  bandages:{name:"Бинты",hint:"Остановить кровотечение",color:"#c8c0aa"},
  med:{name:"Аптечки",hint:"+45 здоровья · F",color:"#ca7c6a"},
  parts:{name:"Детали",hint:"Ремонт и приманки",color:"#9caaa8"},
  fuel:{name:"Канистры",hint:"Запечатанный запас топлива",color:"#d4a762"},
  fuelStock:{name:"Топливо",hint:"Запас в открытых канистрах",color:"#d4a762"},
  wood:{name:"Дерево",hint:"Костёр и шины",color:"#ab8a61"},
  molotov:{name:"Коктейли",hint:"Расходный предмет · бросок",color:"#9eba87"},
  fish:{name:"Рыба",hint:"Приготовить у костра",color:"#9bb9a5"},
  rawWater:{name:"Сырая вода",hint:"Вскипятить у костра",color:"#779b93"},
  flashlight:{name:"Фонарик",hint:"Освещение по требованию",color:"#cdb47c"},
  ammo:{name:"Патроны",hint:"Боезапас автомата",color:"#c6a96a"},
  shotgunAmmo:{name:"Дробь",hint:"Боезапас дробовика",color:"#b87a68"},
  rifleAmmo:{name:"Винтовочные патроны",hint:"Боезапас винтовки",color:"#bac18d"},
  arrows:{name:"Стрелы",hint:"Боезапас лука",color:"#a99775"},
  bolts:{name:"Болты",hint:"Боезапас арбалета",color:"#949b9c"},
  pistolAmmo:{name:"Пистолетные патроны",hint:"Боезапас пистолета",color:"#b5a785"},
};
export type PickupItem={id:ItemId; count:number; unit?:string};
export function mergePickups(items:readonly PickupItem[]):PickupItem[]{
  const result=new Map<string,PickupItem>();
  for(const item of items){
    if(!(item.count>0)||!Number.isFinite(item.count)||!inventoryItems[item.id])continue;
    const k=item.id+":"+String(item.unit??"");
    const old=result.get(k);
    result.set(k,{...item,count:((old?.count??0)+item.count)});
  }
  return [...result.values()];
}
export type BagCounts=Partial<Record<ItemId,number>>;
export function gainedItems(before:BagCounts,after:BagCounts):PickupItem[]{
  return mergePickups(Object.entries(after).map(([id,count])=>({
    id:id as ItemId,count:(count??0)-(before[id as ItemId]??0),...(id==="fuelStock"?{unit:"л"}:{})
  })));
}
export const itemAmount=(value:number)=>Number.isFinite(value)?String(Math.round(value*10)/10):"∞";
