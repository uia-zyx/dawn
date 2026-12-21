import { world as w } from "../engine/state";
import { chunks, collected } from "../engine/world";
import { dist } from "../engine/math";
import { sample, seedKey } from "../engine/scenery";
import { vehicleSpec } from "../config/offroad";
import { keyLabel } from "../config/controls";
import { notify } from "./hud";
import { save } from "./save";
export const fuelHint = () => "["+keyLabel("KeyT")+"] СЛИТЬ ТОПЛИВО";
export function nearbyFuel() {
  if(w.player.car||w.floor!==1||w.lift) return undefined;
  const car=w.cars.find(c=>Math.abs(c.speed)<.25&&c.fuel>0.5&&dist(c,w.player)<3.15);
  if(car) return {car,amount:Math.min(10,car.fuel*vehicleSpec(car.style).liters/100)};
  const origin=seedKey(w.seed);
  for(const chunk of chunks.values()) for(const wreck of chunk.objects) {
    if(!["wreck","tractor","combine","military-truck"].includes(wreck.type)||dist(wreck,w.player)>3.25)continue;
    const id="fuel:"+wreck.id;
    if(!collected.has(id)) return {id,amount:3+Math.floor(sample(origin,wreck.x,wreck.z,41)*9)};
  }
}
export function drainFuel() {
  const source=nearbyFuel();
  if(!source) return notify("Подойдите к стоящей машине или остову");
  const amount=Math.floor(Math.min(source.amount,60-w.fuelStock)*10)/10;
  if(amount<.1) return notify("Нет места в канистрах");
  if(source.car) source.car.fuel=Math.max(0,source.car.fuel-amount/vehicleSpec(source.car.style).liters*100);
  if(source.id) {
    if(amount<source.amount) return notify("Освободите место в канистрах для всего остатка");
    collected.add(source.id);
  }
  w.fuelStock=Math.min(60,w.fuelStock+amount);
  notify("Слито "+amount.toFixed(1)+" л · в канистрах "+w.fuelStock.toFixed(1)+" л");
  save();
}
