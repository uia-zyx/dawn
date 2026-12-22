import { officeStops } from "../config/office";
import { canTakeCommute, disarmed, introControlled, morningTask, officeIndex } from "../systems/episode";
import { peaceful } from "../config/episode";
import { waterDepth } from "../engine/river";
import { formatDistance, expeditionLength } from "../config/expedition";
import { mission } from "../systems/expedition";
import { nearbyPerson, nameOf } from "../systems/survivors";
import { stairHint, playerHeight } from "../engine/stairs";
import { nearbyAction } from "../systems/search";
import { nearDoor } from "../systems/interactions";
import clsx from "clsx";
import { world as w } from "../engine/state";
import { useUI } from "./store";
import { map } from "../engine/map";
import { dist } from "../engine/math";
import { goal } from "../systems/radio";
import { nearestCar } from "../systems/vehicles";
import { weatherTypes } from "../config/weather";
import { weapons } from "../config/weapons";
import { useEffect, useRef } from "react";
import { vehicleSpec } from "../config/offroad";
import { fuelHint, nearbyFuel, canRefuel, refuelHint } from "../systems/fuel";
import { keyLabel } from "../config/controls";
import { dangerAt } from "../systems/pressureZones";
import { pressureLabel } from "../config/pressure";
import { habitat, habitatLabel } from "../engine/biomes";
import { cityPark } from "../engine/urbanPlan";
import { terrain, townDistrictAt } from "../engine/region";
import { sheltered } from "../systems/survival";

export function publishHUD() {
  if (w.elapsed - useUI.getState().tick > 0.075)
    useUI.setState({ tick: w.elapsed });
}
function Meter({
  label,
  value,
  id,
}: {
  label: string;
  value: number;
  id: string;
}) {
  return (
    <>
      <div className="label">
        {label} {Math.ceil(value)}
      </div>
      <div className="bar">
        <div className="fill" id={id} style={{ width: value + "%" }} />
      </div>
    </>
  );
}
export function Hud() {
  const mount = useRef<HTMLDivElement>(null);
  useEffect(() => {
    map.width = map.height = 160;
    map.id = "map";
    mount.current!.append(map);
  }, []);
  useUI((s) => s.tick);
  const message = useUI((s) => s.message);
  const menu = useUI((s) => s.menu);
  const p = w.player,
    c = p.car,
    g = goal(), m=mission(),
    weapon = weapons[w.currentWeapon];
  const pE=introControlled(), quiet=peaceful(w.episode);
  const person = nearbyPerson(), action = disarmed()?undefined:nearbyAction(), door = nearDoor();
  const ground=terrain(p.x,p.z);
  const biome=habitatLabel[habitat(ground)];
  const district=townDistrictAt(p.x,p.z), park=district&&cityPark(district,p.x,p.z);
  const area=park?park.name:ground.massif ? ground.massif+" · "+biome :
    ground.surface ? townDistrictAt(p.x,p.z)?.name??biome : biome;
  const range = g ? Math.ceil(dist(p, g)) : Infinity;
  const tip =
    (person && !door && !action
      ? "[E] " + nameOf(person) + (range <= 3 ? " · [Q] СЮЖЕТ" : "")
      : "") ||
    stairHint() ||
    (w.floor === 1 && range <= 3
      ? pE?"[Q] ВЫПОЛНИТЬ ЦЕЛЬ":"[Q] ВЫЙТИ НА СВЯЗЬ"
      : c
        ? "[E] ВЫЙТИ"
        : action
          ? "[E] " + action.label
          : door
            ? "[E] ДВЕРЬ"
            : !disarmed() && nearestCar()
              ? "[E] СЕСТЬ В МАШИНУ"
              : "");
  return (
    <div id="hud" style={{ display: menu ? "none" : "block" }}>
      <div id="stats" className="panel">
        <Meter id="health" label="ЗДОРОВЬЕ" value={p.hp} />
        <Meter id="stamina" label="ВЫНОСЛИВОСТЬ" value={p.stamina} />
        {c && (
          <>
            <Meter
              id="carHealth"
              label="КУЗОВ"
              value={(100 * c.hp) / c.maxHp}
            />
            {(c.waterlog??0)>=.87 ? <div className="needs urgent">ДВИГАТЕЛЬ ЗАЛИТ · E — ВЫЙТИ</div> :
              waterDepth(c)>.12 ? <div className="needs">В ВОДЕ · {waterDepth(c).toFixed(1)} м</div> : null}
            {c.panels&&Math.max(c.panels.front,c.panels.rear,c.panels.left,c.panels.right)>.15&&
              <div className="needs">КУЗОВ ДЕФОРМИРОВАН</div>}
            Топливо {(vehicleSpec(c.style).liters*c.fuel/100).toFixed(1)} / {vehicleSpec(c.style).liters} л<br />
          </>
        )}
        ✚ Аптечки {p.meds}
        <div
          className={clsx("needs", {
            urgent:
              w.vitals.bleeding || w.vitals.water < 20 || w.vitals.hunger < 20,
          })}
        >
          {w.vitals.bleeding
            ? "КРОВОТЕЧЕНИЕ"
            : w.crouching
              ? "СКРЫТНО"
              : "Еда " +
                Math.ceil(w.vitals.hunger) +
                " · Вода " +
                Math.ceil(w.vitals.water)}
        </div>
      </div>
      <div id="score">
        <div id="wave" data-world-x={g?.x} data-world-z={g?.z}>
          {g ? g.place + " · " + formatDistance(range) : w.ending || "ВЫЖИВАНИЕ"}
        </div>
        <div id="kills">
          {pE ? (quiet ? morningTask() ? "УТРО · [E] ДВЕРЬ / [Q] СВОДКА" : w.episode?.step===0?"СМЕНА · "+(officeIndex()+1)+"/"+officeStops.length:"ЭПИЗОД 1 · ДОРОГА ДОМОЙ" : "ЭПИЗОД 1 · ЛАГЕРЬ СОСНЫ")
          : <>{m ? "ГЛАВА "+(m.chapter+1)+"/3 · ПОСТЫ "+w.journey.choices.length+"/"+expeditionLength+" · " : g ? "РАССЛЕДОВАНИЕ · " : ""}ЗАРАЖЁННЫХ {pressureLabel[dangerAt(p)]} / СБИТО {w.kills}</>}
        </div>
        {canTakeCommute() && <div>[J] СЛУЖЕБНЫЙ АВТОБУС</div>}
      </div>
      <div id="mapPanel" className="panel">
        <div ref={mount} />
        <div id="worldInfo">
          {(w.floor > 1 || !!w.lift) &&
            "Этаж " + w.floor + " · " + playerHeight().toFixed(1) + " м"}
          {(w.floor > 1 || !!w.lift) && <br />}
          {new Date(w.dayTime * 3600000).toISOString().slice(11, 16)} ·{" "}
          {weatherTypes[w.weatherIndex].name} · {w.air}°
          {sheltered() && " · ПОД КРЫШЕЙ"}
          {(w.mud > .38 || (c?.bog?.sink??0)>.79) && !sheltered() && <><br/>{c && (c.bog?.sink ?? 0) > .79 ? "КОЛЁСА В ГРЯЗИ" : !c && w.footSink>.78 ? "НОГИ ВЯЗНУТ" : "ГРЯЗЬ"} · {Math.round((c ? Math.max(w.mud,c.bog?.sink??0):w.mud)*100)}%</>}
          <br />{area} · X {Math.floor(p.x)}　Z {Math.floor(p.z)}
        </div>
      </div>
      <div id="ammoPanel" className="panel" style={{display:disarmed()?"none":undefined}}>
        <div id="weapon">{c ? "АВТОМОБИЛЬ" : weapon.name}</div>
        <div id="ammo">
          {c
            ? Math.round(Math.abs(c.speed) * 3.6) + " км/ч"
            : weapon.ammo +
              " / " +
              (isFinite(weapon.reserve) ? weapon.reserve : "∞")}
        </div>
        <div className="label">
          {c
            ? "ПРОБЕЛ — РУЧНИК"
            : w.reloadTime > 0
              ? "ПЕРЕЗАРЯДКА…"
              : "ЛКМ — ОГОНЬ"}
        </div>
      </div>
      {disarmed()?<div id="controls">WASD — движение · SHIFT — бег
        <br/>E — открыть дверь / говорить
        <br/>Q — выполнить цель · J — журнал
        <br/>М — карта · ESC — пауза</div>:<div id="controls">
        WASD — движение · SHIFT — бег
        <br />E — действие / спутник · F — аптечка
        <br />
        М — карта · G — копать
        <br />
        1–6 — оружие · R — перезарядка
        <br />I — рюкзак · V — удар · C — скрытно
        <br />{keyLabel("KeyL")} — поджечь траву · {keyLabel("KeyB")} — коктейль ({w.supplies.molotov})
        <br />{keyLabel("KeyX")} — приманка ({w.supplies.parts} дет.) · {keyLabel("KeyT")} — слить · {keyLabel("KeyY")} — заправить
        <br />J — журнал · P — погода · ESC — пауза
      </div>}
      <div id="tip">{[tip, !disarmed() && !c && nearbyFuel() ? fuelHint() : "",!disarmed() && canRefuel() ? refuelHint() : ""].filter(Boolean).join(" · ")}</div>
      <div id="message">{w.messageTime > 0 ? message : ""}</div>
      <div id="crosshair" hidden={!!c||disarmed()} />
      <div id="damage" style={{ opacity: w.damageFlash }} />
    </div>
  );
}
