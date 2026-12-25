import {announcePickup} from "./lootFeedback";
import { waterDepth } from "../engine/river";
import type { Car } from "../engine/types";
import {transferFuel, fuelReserveLimit, tankLiters, spendFuel, wreckFuelRemaining, recordWreckFuel} from "../config/fuelTransfer";
import { world as w } from "../engine/state";
import { chunks, collected } from "../engine/world";
import { dist } from "../engine/math";
import { sample, seedKey } from "../engine/scenery";
import { vehicleSpec } from "../config/offroad";
import { keyLabel } from "../config/controls";
import { notify } from "./hud";
import { save } from "./save";
const canAccessFuel=(c:Car)=>!(c.fire && c.fire>0) && waterDepth(c)<.40;
export const fuelHint = () => "["+keyLabel("KeyT")+"] СЛИТЬ ТОПЛИВО";
export function nearbyFuel() {
  if(w.player.car||w.floor!==1||w.lift) return undefined;
  const car=w.cars.find(c=>Math.abs(c.speed)<.25&&tankLiters(vehicleSpec(c.style).liters,c.fuel)>=.1&&dist(c,w.player)<3.15&&canAccessFuel(c));
  if(car) return {car,amount:Math.min(10,tankLiters(vehicleSpec(car.style).liters,car.fuel))};
  const origin=seedKey(w.seed);
  for(const chunk of chunks.values()) for(const wreck of chunk.objects) {
    if(!["wreck","tractor","combine","military-truck"].includes(wreck.type)||dist(wreck,w.player)>3.25)continue;
    const id="fuel:"+wreck.id;
    const amount=wreckFuelRemaining(collected,id,3+Math.floor(sample(origin,wreck.x,wreck.z,41)*9));
    if(amount>=.1)return {id,amount};
  }
}
export function drainFuel() {
  const source=nearbyFuel();
  if(!source) return notify("Подойдите к стоящей машине или остову");
  const amount=Math.floor(Math.min(source.amount,fuelReserveLimit-w.fuelStock)*10+1e-8)/10;
  if(amount<.1) return notify("Нет места в канистрах");
  if(source.car) source.car.fuel=spendFuel(vehicleSpec(source.car.style).liters,source.car.fuel,amount);
  if(source.id) recordWreckFuel(collected,source.id,source.amount,amount);
  w.fuelStock=Math.min(fuelReserveLimit,w.fuelStock+amount);
  announcePickup([{id:"fuelStock",count:amount,unit:"л"}]);
  notify("Слито "+amount.toFixed(1)+" л · в канистрах "+w.fuelStock.toFixed(1)+" л");
  save();
}

export function refuelTarget() {
  if(w.floor!==1||w.lift)return undefined;
  if(w.player.car)return w.player.car.hp>0&&canAccessFuel(w.player.car)?w.player.car:undefined;
  let target:Car|undefined=undefined, nearest=4.2;
  for(const candidate of w.cars) {
    const d=dist(candidate,w.player);
    if(candidate.hp>0&&d<=nearest&&canAccessFuel(candidate)){target=candidate;nearest=d;}
  }
  return target;
}
export function canRefuel() {
  const car=refuelTarget();
  return !!car && Math.abs(car.speed)<.65 && vehicleSpec(car.style).liters-tankLiters(vehicleSpec(car.style).liters,car.fuel)>=.05 &&
    (w.fuelStock>=.05||w.supplies.fuel>0);
}
export const refuelHint = () => "["+keyLabel("KeyY")+"] ЗАПРАВИТЬ";
export function refuel() {
  const car=refuelTarget();
  if(w.player.car&&!canAccessFuel(w.player.car))return notify("ЗАПРАВКА НЕДОСТУПНА · машина в огне или глубокой воде");
  if(!car)return notify("Подойдите к целой машине");
  if(Math.abs(car.speed)>=.65)return notify("Остановите машину для заправки");
  const capacity=vehicleSpec(car.style).liters;
  if(capacity-tankLiters(capacity,car.fuel)<.05)return notify("Бак уже полный");
  const fuel=transferFuel(capacity,car.fuel,w.fuelStock,w.supplies.fuel);
  if(!fuel.amount)return notify("Нет топлива · слейте из другой машины или найдите канистру");
  car.fuel=fuel.tankPercent;
  w.fuelStock=fuel.reserve;
  w.supplies.fuel=fuel.canisters;
  notify("Залито "+fuel.amount.toFixed(1)+" л · бак "+tankLiters(capacity,car.fuel).toFixed(1)+" / "+capacity+" л");
  save();
}
