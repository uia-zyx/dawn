import {bearing} from "../config/exploration";
import {nearbyExploration} from "../systems/exploration";
import {toggleFlashlight} from "../systems/flashlight";
import {walkMode} from "../systems/walkControls";
import {readMobileDevice} from "../config/mobile";
import {aimScreen} from "../engine/aimPointState";
import { dachaPrompt } from "../systems/dachaDrive";
import { seatPose, seatHint, toggleSeat } from "../systems/seat";
import { petMenu } from "../systems/petStory";
import { officeStops } from "../config/office";
import {
  canTakeCommute,
  disarmed,
  introControlled,
  morningTask,
  officeIndex,
} from "../systems/episode";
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
import { useEffect, useRef, useState } from "react";
import {tankLiters} from "../config/fuelTransfer";
import { vehicleSpec } from "../config/offroad";
import { fuelHint, nearbyFuel, canRefuel, refuelHint } from "../systems/fuel";
import { keyLabel } from "../config/controls";
import { dangerAt } from "../systems/pressureZones";
import { pressureLabel } from "../config/pressure";
import { habitat, habitatLabel } from "../engine/biomes";
import { cityBlockAt, cityPark } from "../engine/urbanPlan";
import { terrain, townDistrictAt } from "../engine/region";
import { sheltered } from "../systems/survival";
import { Clock3, CircleHelp, PawPrint, Flashlight, Heart, Activity, Car, ChevronDown, BookOpen, Backpack, Map as MapIcon, Pause, Compass, type LucideIcon } from "lucide-react";
import { performAction } from "../systems/input";
import { useFieldTask } from "../systems/fieldTasks";
import "./hud.css";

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
  const Icon=id==="health"?Heart:id==="stamina"?Activity:Car;
  const amount=Math.max(0,Math.min(100,value));
  return (
    <div className="hud-meter" title={label+" · "+Math.ceil(amount)+"%"}>
      <div className="label"><Icon size={13} aria-hidden="true"/><span className="hud-meter-name">{label}</span><b>{Math.ceil(amount)}</b></div>
      <div className="bar" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.ceil(amount)}>
        <div className="fill" id={id} style={{ width: amount + "%" }} />
      </div>
    </div>
  );
}
function gameClock(hours: number) {
  const minutes = ((Math.floor(hours * 60) % 1440) + 1440) % 1440;
  return [Math.floor(minutes / 60), minutes % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}
function QuickButton({label,shortcut,icon:Icon,onClick,pressed}:{label:string;shortcut?:string;icon:LucideIcon;onClick:()=>void;pressed?:boolean}){
  return <button type="button" className="hud-quick" aria-label={label} title={label+(shortcut?" · "+shortcut:"")} aria-pressed={pressed} onClick={onClick}
    onKeyDown={e=>{if(e.key===" "||e.key==="Enter")e.stopPropagation();}}><Icon size={18} aria-hidden="true"/>{shortcut&&<kbd aria-hidden="true">{shortcut}</kbd>}</button>;
}
export function Hud() {
  const mount = useRef<HTMLDivElement>(null);
  const [help, setHelp] = useState(false);
  const [details,setDetails]=useState(false),[miniMap,setMiniMap]=useState(true);
  const helpButton=useRef<HTMLButtonElement>(null);
  useEffect(() => {
    map.width = map.height = 160;
    map.id = "map";
    mount.current!.append(map);
  }, []);
  useUI((s) => s.tick);
  const message = useUI((s) => s.message);
  const mobile=readMobileDevice();
  const tipLabel=(value:string)=>mobile?value.replace(/\[E\]/g,"ДЕЙСТВИЕ ·").replace(/\[Q\]/g,"ЦЕЛЬ ·").replace(/\[T\]/g,"ЕЩЁ ·").replace(/\[Y\]/g,"ЕЩЁ ·"):value;
  const menu = useUI((s) => s.menu),modal=useUI(s=>s.modal),atlas=useUI(s=>s.atlas),film=useUI(s=>s.film);
  const field=useFieldTask(s=>s.task);
  const obstructed=!!(menu||modal||atlas||film||field);
  useEffect(()=>{if(obstructed)setHelp(false);},[obstructed]);
  useEffect(()=>{
    if(!help)return;
    const close=(e:KeyboardEvent)=>{if(e.key!=="Escape")return;e.preventDefault();e.stopImmediatePropagation();setHelp(false);if(document.activeElement?.closest("#hudHelp"))helpButton.current?.focus();};
    addEventListener("keydown",close,true);return()=>removeEventListener("keydown",close,true);
  },[help]);
  const p = w.player,
    c = p.car,
    g = goal(),
    m = mission(),
    weapon = weapons[w.currentWeapon];
  const pE = introControlled(),
    quiet = peaceful(w.episode),
    peacefulControls = disarmed();
  const clock = gameClock(w.dayTime),
    roof = sheltered();
  const pressure = !pE ? dangerAt(p) : undefined;
  const person = nearbyPerson(),
    action = (disarmed() ? undefined : nearbyAction())??nearbyExploration(),
    door = nearDoor();
  const ground = terrain(p.x, p.z);
  const biome = habitatLabel[habitat(ground)];
  const district = townDistrictAt(p.x, p.z),
    park = district && cityPark(district, p.x, p.z);
  const yard=district&&cityBlockAt(district,p.x,p.z)?.yard;
  const nearYard=yard&&Math.abs(p.x-yard.x)<yard.wid+2&&Math.abs(p.z-yard.z)<yard.dep+2;
  const stop=district?.stops?.find(s=>dist(s,p)<6);
  const area = park
    ? park.name
    : nearYard&&district
      ? district.name+" · "+yard.name
      : stop&&district
        ? district.name+" · "+stop.name
    : ground.massif
      ? ground.massif + " · " + biome
      : ground.surface
        ? (townDistrictAt(p.x, p.z)?.name ?? biome)
        : biome;
  const range = g ? Math.ceil(dist(p, g)) : Infinity;
  const storyTip = w.floor===1&&range<=3
    ? pE?"[Q] ВЫПОЛНИТЬ ЦЕЛЬ":"[Q] ВЫЙТИ НА СВЯЗЬ" : "";
  const doorTip=door?(w.openDoors.has(door.id)?"[E] ЗАКРЫТЬ ДВЕРЬ":"[E] ОТКРЫТЬ ДВЕРЬ"):"";
  const tip = seatPose() ? seatHint() :
    (person && !door && !action
      ? "[E] " + nameOf(person) + (range <= 3 ? " · [Q] СЮЖЕТ" : "")
      : "") ||
    stairHint() ||
    dachaPrompt() ||
    (doorTip&&!action ? doorTip+(storyTip?" · "+storyTip:"")
      : storyTip || (c ? "[E] ВЫЙТИ" : action
        ? "[E] "+action.label
        : seatHint() || (!disarmed() && nearestCar()
          ? "[E] СЕСТЬ В МАШИНУ" : "")));
  const urgentNeeds=!peacefulControls&&(w.vitals.bleeding||w.vitals.water<20||w.vitals.hunger<20);
  return (
    <div id="hud" style={{ display: obstructed ? "none" : "block" }}>
      <div id="hudTop">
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
              {(c.waterlog ?? 0) >= 0.87 ? (
                <div className="needs urgent">ДВИГАТЕЛЬ ЗАЛИТ · E — ВЫЙТИ</div>
              ) : waterDepth(c) > 0.12 ? (
                <div className="needs">
                  В ВОДЕ · {waterDepth(c).toFixed(1)} м
                </div>
              ) : null}
              {c.panels &&
                Math.max(
                  c.panels.front,
                  c.panels.rear,
                  c.panels.left,
                  c.panels.right,
                ) > 0.15 && <div className="needs">КУЗОВ ДЕФОРМИРОВАН</div>}
              <div className="hud-fuel">
                Бак{" "}
                <strong>
                  {tankLiters(vehicleSpec(c.style).liters,c.fuel).toFixed(1)} /{" "}
                  {vehicleSpec(c.style).liters} л
                </strong>
              </div>
            </>
          )}
          {urgentNeeds&&<div className="needs urgent">{w.vitals.bleeding?"КРОВОТЕЧЕНИЕ":"Еда "+Math.ceil(w.vitals.hunger)+" · Вода "+Math.ceil(w.vitals.water)}</div>}
          {!peacefulControls&&w.crouching&&<div className="needs">СКРЫТНО</div>}
          {!peacefulControls&&<button type="button" className="hud-detail-toggle" aria-label="Состояние персонажа" aria-expanded={details} aria-controls="hudVitalDetails" onClick={()=>setDetails(v=>!v)} onKeyDown={e=>{if(e.key===" "||e.key==="Enter")e.stopPropagation();}}>
            <span>Состояние</span><ChevronDown size={13} aria-hidden="true"/></button>}
          {!peacefulControls&&<div id="hudVitalDetails" hidden={!details} className="hud-vital-details">
            <div className="hud-meds">Аптечки <strong>{p.meds}</strong></div>
            <div className={clsx("needs",{urgent:urgentNeeds})}>Еда {Math.ceil(w.vitals.hunger)} · Вода {Math.ceil(w.vitals.water)}</div>
          </div>}
        </div>
        <div id="score">
          <div id="wave" data-world-x={g?.x} data-world-z={g?.z}>
            {g
              ? g.place + " · " + formatDistance(range) + (range>4?" · "+bearing(p,g):"")
              : w.ending || "ВЫЖИВАНИЕ"}
          </div>
          <div id="kills">
            {pE ? (
              quiet ? (
                morningTask() ? (
                  "Утро"
                ) : w.episode?.step === 0 ? (
                  "Смена " + (officeIndex() + 1) + "/" + officeStops.length
                ) : (
                  "Поездка за город"
                )
              ) : (
                "Лагерь «Сосны»"
              )
            ) : (
              <>
                {m
                  ? "ГЛАВА " +
                    (m.chapter + 1) +
                    "/3 · " +
                    w.journey.choices.length +
                    "/" +
                    expeditionLength +
                    " постов"
                  : ""}
                {pressure && (pressure === "dense" || pressure === "hotspot")
                  ? (m ? " · " : "") + "Заражённых: " + pressureLabel[pressure]
                  : ""}
              </>
            )}
          </div>
          {canTakeCommute() && (
            <div className="hud-commute">
              {mobile?"Журнал": " ["+keyLabel("KeyJ")+"]"} Служебный автобус
            </div>
          )}
        </div>
        <div id="hudRight">
          <div className="hud-clock-row"><time
            id="gameClock"
            dateTime={clock}
            aria-label={"Игровое время " + clock}
          >
            <Clock3 size={15} aria-hidden="true" focusable="false" />
            {clock}
          </time><button type="button" className="hud-map-toggle" aria-label={miniMap?"Скрыть мини-карту":"Показать мини-карту"} aria-expanded={miniMap} aria-controls="hudMiniMap" onClick={()=>setMiniMap(v=>!v)} onKeyDown={e=>{if(e.key===" "||e.key==="Enter")e.stopPropagation();}}><Compass size={17} aria-hidden="true"/></button></div>
          <div id="mapPanel" className="panel">
            <div id="hudMiniMap" hidden={!miniMap} ref={mount} />
            <div
              id="worldInfo"
              data-world-x={Math.floor(p.x)}
              data-world-z={Math.floor(p.z)}
            >
              {(w.floor > 1 || !!w.lift) && (
                <div>
                  Этаж {w.floor} · {playerHeight().toFixed(1)} м
                </div>
              )}
              <div>
                {weatherTypes[w.weatherIndex].name} · {w.air}°
              </div>
              {roof && <div>ПОД КРЫШЕЙ</div>}
              {(w.mud > 0.38 || (c?.bog?.sink ?? 0) > 0.79) && !roof && (
                <div className="hud-hazard">
                  {c && (c.bog?.sink ?? 0) > 0.79
                    ? "КОЛЁСА В ГРЯЗИ"
                    : !c && w.footSink > 0.78
                      ? "НОГИ ВЯЗНУТ"
                      : "ГРЯЗЬ"}{" "}
                  ·{" "}
                  {Math.round(
                    (c ? Math.max(w.mud, c.bog?.sink ?? 0) : w.mud) * 100,
                  )}
                  %
                </div>
              )}
              <div className="hud-area" title={area}>
                {area}
              </div>
              <span className="hud-sr">
                X {Math.floor(p.x)}　Z {Math.floor(p.z)}
              </span>
            </div>
          </div>
        </div>
      </div>
      <div
        id="ammoPanel"
        className="panel"
        style={{ display: disarmed() ? "none" : undefined }}
      >
        <div id="weapon">{c ? "АВТОМОБИЛЬ" : weapon.name}</div>
        <div id="ammo">
          {c
            ? Math.round(Math.abs(c.speed) * 3.6) + " км/ч"
            : weapon.ammo +
              " / " +
              (isFinite(weapon.reserve) ? weapon.reserve : "∞")}
        </div>
        {!c && w.reloadTime > 0 && (
          <div className="label hud-reload">ПЕРЕЗАРЯДКА</div>
        )}
      </div>
      <div id="controls" onPointerDown={(e) => e.stopPropagation()}>
        {help && (
          <div id="hudHelp">
            <div>{c ? "WASD — управление машиной" : walkMode()==="hybrid" ? "W — к курсору · A/D — влево/вправо по экрану · S — назад" : walkMode()==="cursor" ? "WASD — относительно курсора" : "WASD — движение по экрану"} · SHIFT — бег</div>
            <div>
              {keyLabel("KeyE")} — действие · {keyLabel("KeyQ")} — цель
            </div>
            <div>
              {keyLabel("KeyJ")} — журнал · {keyLabel("KeyM")} — карта · ESC —
              пауза
            </div>
            <div>{keyLabel("KeyU")} — фонарик</div>
            {!peacefulControls && (
              <>
                <div>
                  ЛКМ — огонь · 1–6 — оружие · {keyLabel("KeyR")} — перезарядка
                </div>
                <div>
                  {keyLabel("KeyI")} — рюкзак · {keyLabel("KeyF")} — аптечка ·{" "}
                  {keyLabel("KeyV")} — удар · {keyLabel("KeyC")} — скрытно
                </div>
                <div>
                  {keyLabel("KeyG")} — копать · {keyLabel("KeyL")} — поджечь
                  траву · {keyLabel("KeyB")} — коктейль ({w.supplies.molotov})
                </div>
                <div>
                  {keyLabel("KeyX")} — приманка ({w.supplies.parts} дет.) ·{" "}
                  {keyLabel("KeyP")} — погода
                </div>
                <div>
                  {keyLabel("KeyT")} — слить · {keyLabel("KeyY")} — заправить ·
                  ПРОБЕЛ — ручник
                </div>
              </>
            )}
          </div>
        )}
        <button
          type="button"
          ref={helpButton}
          className="hud-help-button"
          title="Управление"
          aria-label="Управление"
          aria-expanded={help}
          aria-controls={help ? "hudHelp" : undefined}
          onClick={() => setHelp((open) => !open)}
          onKeyDown={(e) => {
            if (e.key === " " || e.key === "Enter") e.stopPropagation();
            if (e.key === "Escape" && help) {
              e.preventDefault();
              e.stopPropagation();
              setHelp(false);
            }
          }}
        >
          <CircleHelp size={17} aria-hidden="true" />
          <span className="hud-sr">Управление</span>
        </button>
        <QuickButton label="Карта" shortcut={keyLabel("KeyM")} icon={MapIcon} onClick={()=>performAction("KeyM")}/>
        <QuickButton label="Журнал" shortcut={keyLabel("KeyJ")} icon={BookOpen} onClick={()=>performAction("KeyJ")}/>
        {!peacefulControls&&<QuickButton label="Рюкзак" shortcut={keyLabel("KeyI")} icon={Backpack} onClick={()=>performAction("KeyI")}/>}
        {!mobile&&!c&&<QuickButton label="Фонарик" shortcut={keyLabel("KeyU")} icon={Flashlight} pressed={w.flashlight} onClick={toggleFlashlight}/>}
        {w.pet&&<QuickButton label={"Питомец · "+w.pet.name+(w.pet.hp<55?" · "+Math.ceil(w.pet.hp)+"%":"")} shortcut={keyLabel("KeyH")} icon={PawPrint} onClick={petMenu}/>}
        <QuickButton label="Пауза" shortcut="Esc" icon={Pause} onClick={()=>performAction("Escape")}/>
      </div>
      <div id="tip">
        {tip&&tip===seatHint() ? <button type="button" className="hud-seat-action"
          onPointerDown={(e)=>e.stopPropagation()} onClick={()=>toggleSeat()}>{tipLabel(tip)}</button> : [
          tip,
          !disarmed() && !c && nearbyFuel() ? fuelHint() : "",
          !disarmed() && canRefuel() ? refuelHint() : "",
        ]
          .filter(Boolean)
          .map(tipLabel)
          .join(" · ")}
      </div>
      <div id="message">{w.messageTime > 0 ? message : ""}</div>
      <div id="crosshair" aria-hidden="true" style={{left:aimScreen.x,top:aimScreen.y}} />
      <div id="damage" style={{ opacity: w.damageFlash }} />
    </div>
  );
}
