import { campActions } from "./camp";
import { world as w } from "../engine/state";
import { balance } from "../config/balance";
import { hurtPlayer } from "./player";
import { show, type Action } from "../ui/store";
import { resumeGame } from "./session";
import { nearestCar } from "./vehicles";
import { save } from "./save";
import { vehicleSpec } from "../config/offroad";
import { drainFuel, nearbyFuel } from "./fuel";
import { atBuilding, ruinKey } from "../engine/region";
import { destroyed } from "../engine/world";
export function sheltered() {
  const site = atBuilding(w.player, -0.5);
  return !!site && ![0, 8, 12, 13].includes(site.kind) && !destroyed.has(ruinKey(site));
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
export function inventory() {
  w.state = "reading";
  const s = w.supplies,
    v = w.vitals,
    p = w.player,
    car = p.car || nearestCar();
  const list: Action[] = [];
  function option(label: string, enabled: boolean, action: () => void) {
    if (enabled)
      list.push([
        label,
        () => {
          action();
          save();
          inventory();
        },
      ]);
  }
  option("Выпить воду", s.water > 0 && v.water < 100, () => {
    s.water--;
    v.water = Math.min(100, v.water + 50);
  });
  option("Съесть паёк", s.food > 0 && v.hunger < 100, () => {
    s.food--;
    v.hunger = Math.min(100, v.hunger + 45);
  });
  option("Перевязать рану", s.bandages > 0 && v.bleeding, () => {
    s.bandages--;
    v.bleeding = false;
  });
  option("Собрать аптечку · 2 бинта", s.bandages >= 2, () => {
    s.bandages -= 2;
    p.meds++;
  });
  option("Сделать шину · 2 дерева", s.wood >= 2 && p.hp < 100, () => {
    s.wood -= 2;
    p.hp = Math.min(100, p.hp + 15);
  });
  if (nearbyFuel()) list.push(["Слить топливо в канистру", () => { drainFuel(); inventory(); }]);
  if (car) {
    option("Залить топливо из запаса", car.fuel < 99 && w.fuelStock >= .1, () => {
      const capacity=vehicleSpec(car.style).liters;
      const used=Math.min(w.fuelStock,(100-car.fuel)*capacity/100);
      w.fuelStock=Math.max(0,w.fuelStock-used);
      car.fuel=Math.min(100,car.fuel+used/capacity*100);
    });
    option("Заправить машину", car.fuel < 99 && s.fuel > 0, () => {
      s.fuel--;
      car.fuel = Math.min(100, car.fuel + 50);
    });
    option(
      "Починить кузов · 1 деталь",
      car.hp < car.maxHp && s.parts > 0,
      () => {
        s.parts--;
        car.hp = Math.min(car.maxHp, car.hp + 60);
      },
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
  show(
    "Рюкзак",
    `Сытость ${Math.ceil(v.hunger)}%  Вода ${Math.ceil(v.water)}%  Сон ${Math.ceil(v.rest)}%\nТемпература ${v.temp.toFixed(1)} °C ${v.bleeding ? "· КРОВОТЕЧЕНИЕ" : ""}\n\nПаёк ×${s.food}    Вода ×${s.water}    Бинты ×${s.bandages}\nДетали ×${s.parts}  Канистры ×${s.fuel} · слито ${w.fuelStock.toFixed(1)} л  Дерево ×${s.wood}\n\nРыба ×${w.fish}   Сырая вода ×${w.rawWater}\n\nV — удар по ящикам и деревьям. На берегу доступна рыбалка. У костра можно готовить.`,
    list,
  );
}
