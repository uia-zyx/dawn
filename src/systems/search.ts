import { nearbyOperation } from "./fieldOperations";
import { roadStoryAction } from "./roadStories";
import { nearbyTrailSupplies } from "./encounterCamps";
import { tapeAction } from "./recordings";
import { world as w } from "../engine/state";
import { chunks, collected } from "../engine/world";
import { atBuilding } from "../engine/region";
import { dist, seeded } from "../engine/math";
import {announcePickup} from "./lootFeedback";
import { show, type Action } from "../ui/store";
import { resumeGame } from "./session";
import { save } from "./save";
import type { PickupItem } from "../config/inventoryItems";
import type { Prop } from "../engine/types";

const names = {
  parts: "Деталь",
  food: "Паёк",
  bandages: "Бинт",
  water: "Вода",
  fuel: "Канистра",
  wood: "Доска",
  molotov:"Коктейль",
};
export function contents(o: Prop) {
  const rng = seeded(o.x + (o.floor ?? 1) * 31, o.z);
  const choices:{k:keyof typeof names;rank:number;id:string}[]=(Object.keys(names) as (keyof typeof names)[]).filter(k=>k!=="molotov")
    .map((k) => ({ k, rank: rng(), id: o.id + "/" + k }))
    .sort((a, b) => a.rank - b.rank)
    .slice(0,3);
  // Rare additional game loot, independent of the legacy three items.
  if(rng()<.24)choices.push({k:"molotov" as const,rank:1,id:o.id+"/molotov"});
  return choices.filter(v=>!collected.has(v.id));
}
export function collect(o: Prop, only?: string) {
  const picked:PickupItem[]=[];
  for (const { k, id } of contents(o))
    if (!only || id === only) {
      collected.add(id);
      w.supplies[k]++;
      picked.push({id:k,count:1});
    }
  announcePickup(picked);
  o.chunk.dirty = true;
}
export function nearbyAction() {
  if (w.player.car) return;
  const physical=nearbyOperation();
  if(physical)return physical;
  const side=roadStoryAction();
  if(side)return side;
  const s = atBuilding(w.player);
  if (!s) {
    const camp=nearbyTrailSupplies();
    if(!camp)return;
    const cache="camp-cache:"+camp.id;
    return { label:"ОСМОТРЕТЬ ЯЩИК У СТОЯНКИ",run:()=>{
      w.state="reading";
      const full=!collected.has(cache);
      const actions:Action[]=full?[["Забрать припасы",()=>{
        if(!collected.has(cache)){
          collected.add(cache);
          w.supplies.water++;
          w.supplies.parts++;
          announcePickup([{id:"water",count:1},{id:"parts",count:1}]);
          save();
        }
        resumeGame();
      },"crate"]]:[];
      show(camp.label,full?"В ящике бутылка воды и запасная деталь.":"Ящик уже пуст.",[...actions,["Закрыть",resumeGame]],false,undefined,"loot");
    }};
  }
  if (w.lift) return;
  for (const chunk of chunks.values())
    for (const o of chunk.objects)
      if (
        o.type === "crate" &&
        o.floor === w.floor &&
        dist(o, w.player) < 2.1
      ) {
        function inspect() {
          w.state = "reading";
          const items = contents(o);
          const actions: Action[] = items.map(({ k, id }) => [
            names[k] + " · взять",
            () => {
              collect(o, id);
              save();
              inspect();
            },k,
          ]);
          if (items.length)
            actions.push([
              "Забрать всё",
              () => {
                collect(o);
                save();
                resumeGame();
              },"crate",
            ]);
          show(
            "Ящик · этаж " + w.floor,
            items.length ? "Выберите припасы для рюкзака." : "Здесь пусто.",
            [...actions, ...tapeAction(s!, inspect), ["Закрыть", resumeGame]],
            false,undefined,"loot",
          );
        }
        return { label: "ОСМОТРЕТЬ ЯЩИК", run: inspect };
      }
}
