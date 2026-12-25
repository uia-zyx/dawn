import {createElement} from "react";
import type {BagCounts,ItemId} from "../config/inventoryItems";
import {gainedItems,itemAmount} from "../config/inventoryItems";
import {InventoryPanel} from "../ui/Inventory";
import {weapons} from "../config/weapons";
import {keyLabel} from "../config/controls";
import { campActions } from "./camp";
import { world as w } from "../engine/state";
import { balance } from "../config/balance";
import { hurtPlayer,heal } from "./player";
import {announcePickup} from "./lootFeedback";
import { show, type Action } from "../ui/store";
import { resumeGame } from "./session";
import { nearestCar, repairCar } from "./vehicles";
import { save } from "./save";
import {fuelCanisterLiters,fuelReserveLimit} from "../config/fuelTransfer";
import { drainFuel, nearbyFuel, refuel, refuelTarget } from "./fuel";
import { atBuilding, ruinKey, townDistrictAt } from "../engine/region";
import { destroyed, presentInfill } from "../engine/world";
import { isInfillBuilding, localInfill } from "../engine/urbanInfill";
export function sheltered() {
  const site = atBuilding(w.player, -0.5);
  if(site)return ![0, 8, 12, 13].includes(site.kind) && !destroyed.has(ruinKey(site));
  const {x,z}=w.player,district=townDistrictAt(x,z);
  const infill=district&&Math.max(Math.abs(x-district.hub.x),Math.abs(z-district.hub.z))<district.extent
    ?district.infill:undefined;
  return !!infill&&localInfill(infill,x,z).some(p=>isInfillBuilding(p.kind)&&
    Math.abs(x-p.x)<p.w*.5-.48&&Math.abs(z-p.z)<p.d*.5-.48&&presentInfill(p));
}
export function updateVitals(dt: number) {
  const v = w.vitals,
    t = w.weatherIndex;
  const effort = w.running ? 1.7 : 1;
  w.gunshot = Math.max(0, w.gunshot - dt);
  v.hunger = Math.max(0, v.hunger - balance.hunger * effort * dt);
  v.water = Math.max(0, v.water - balance.thirst * effort * dt);
  v.rest = Math.max(0, v.rest - balance.fatigue * effort * dt);
  const indoors = !w.player.car && sheltered();
  const target = w.player.car
    ? 37
    : indoors
      ? 36.7
    : t === 2
      ? 33
      : t === 1 || t === 4
        ? 35
        : 37;
  v.temp += (target - v.temp) * dt * (indoors ? 0.041 : 0.014);
  if (
    (v.bleeding || !v.hunger || !v.water || v.temp < 34) &&
    Math.floor(w.elapsed / 3) !== Math.floor((w.elapsed - dt) / 3)
  )
    hurtPlayer(2);
}
function bagCounts():BagCounts{
  const {supplies:s,player:p}=w;
  const stock=(i:number)=>weapons[i].ammo+weapons[i].reserve;
  return {...s,med:p.meds,fuelStock:w.fuelStock,fish:w.fish,rawWater:w.rawWater,flashlight:1,
    pistolAmmo:stock(0),ammo:stock(1),shotgunAmmo:stock(2),rifleAmmo:stock(3),arrows:stock(4),bolts:stock(5)};
}
export function inventory() {
  w.state = "reading";
  const s = w.supplies,
    v = w.vitals,
    p = w.player,
    car = p.car || nearestCar();
  const list: Action[] = [];
  function option(label: string, enabled: boolean, action: () => void, icon?:ItemId) {
    if (enabled)
      list.push([
        label,
        () => {
          const before=bagCounts();
          action();
          announcePickup(gainedItems(before,bagCounts()));
          save();
          inventory();
        },icon,
      ]);
  }
  option("Выпить воду", s.water > 0 && v.water < 100, () => {
    s.water--;
    v.water = Math.min(100, v.water + 50);
  },"water");
  option("Съесть паёк", s.food > 0 && v.hunger < 100, () => {
    s.food--;
    v.hunger = Math.min(100, v.hunger + 45);
  },"food");
  option("Перевязать рану", s.bandages > 0 && v.bleeding, () => {
    s.bandages--;
    v.bleeding = false;
  },"bandages");
  option("Собрать аптечку · 2 бинта", s.bandages >= 2, () => {
    s.bandages -= 2;
    p.meds++;
  },"med");
  option("Сделать шину · 2 дерева", s.wood >= 2 && p.hp < 100, () => {
    s.wood -= 2;
    p.hp = Math.min(100, p.hp + 15);
  },"wood");
  option("Использовать аптечку", p.meds>0 && p.hp<100, heal,"med");
  if (nearbyFuel()) list.push(["Слить топливо в канистру", () => { drainFuel(); inventory(); },"fuelStock"]);
  if (refuelTarget()) list.push(["Заправить машину",()=>{refuel();inventory();},"fuel"]);
  if (car) {
    option(
      car.wheelsLost?"Починить кузов и колесо · 1 деталь":"Починить кузов · 1 деталь",
      (car.hp < car.maxHp || !!car.wheelsLost) && s.parts > 0 && !(car.fire && car.fire>0),
      () => {
        s.parts--;
        repairCar(car,60,.53);
      },"parts",
    );
    option(
      "Отдохнуть в машине · 2 часа",
      v.rest < 90 && v.water > 15 && v.hunger > 10,
      () => {
        v.rest = 100;
        v.water -= 15;
        v.hunger -= 10;
        v.temp = 37;
        w.dayTime = (w.dayTime + 2) % 24;
      },
    );
  }
  option("Передохнуть под крышей · 1 час", !p.car && sheltered() && v.rest < 88 && v.water > 12 && v.hunger > 8, () => {
    v.rest = Math.min(100, v.rest + 32);
    v.water -= 12;
    v.hunger -= 8;
    v.temp = Math.max(v.temp, 36.7);
    w.dayTime = (w.dayTime + 1) % 24;
  });
  campActions(option);
  list.push(["Закрыть", resumeGame]);
  const weapon=weapons[w.currentWeapon]??weapons[0];
  const view={
    counts:bagCounts(),
    stats:[
      {name:"Здоровье",value:p.hp,color:"#b76b61"},
      {name:"Сытость",value:v.hunger,color:"#c4a064"},
      {name:"Вода",value:v.water,color:"#70afc7"},
      {name:"Отдых",value:v.rest,color:"#93ab8a"},
    ],
    temperature:v.temp,bleeding:!!v.bleeding,weapon:weapon.name,
    weaponAmmo:weapon.ammo+" / "+itemAmount(weapon.reserve),
    flashlight:w.flashlight,fuelCapacity:fuelReserveLimit,fuelCanister:fuelCanisterLiters,
    shortcut:keyLabel("KeyF")+" — аптечка · "+keyLabel("KeyV")+" — удар",
  };
  show("Рюкзак","Полевые припасы, состояние и доступные действия.",list,false,
    createElement(InventoryPanel,{data:view}),"inventory");
}
