import {useEffect,useRef,useState,type PointerEvent as ReactPointerEvent} from "react";
import {ArrowDown,ArrowLeft,ArrowRight,ArrowUp,Backpack,BookOpen,Crosshair,Flashlight,Hand,Map as MapIcon,MoreHorizontal,Pause,Radio,RotateCcw} from "lucide-react";
import {readMobileDevice,touchVector} from "../config/mobile";
import {weapons} from "../config/weapons";
import {setAimScreen} from "../engine/aimPointState";
import {world as w} from "../engine/state";
import {beginTouchFire,cancelTouchControls,performAction,stopTouchFire} from "../systems/input";
import {touchInput} from "../systems/touchInput";
import {disarmed} from "../systems/episode";
import {useFieldTask} from "../systems/fieldTasks";
import {useUI} from "./store";
import "./mobile.css";

const secondaryActions=[
  ["KeyI","Рюкзак"],["KeyF","Аптечка"],["KeyV","Удар"],
  ["KeyG","Копать"],["KeyL","Поджечь траву"],["KeyB","Коктейль"],
  ["KeyX","Приманка"],["KeyT","Слить топливо"],["KeyY","Заправить"],
  ["KeyP","Погода"],["KeyH","Питомец"],
] as const;

export function useTouchDevice(){
  const [mobile,setMobile]=useState(readMobileDevice);
  useEffect(()=>{
    const query=matchMedia("(pointer: coarse)");
    const change=()=>setMobile(readMobileDevice());
    query.addEventListener?.("change",change);
    addEventListener("resize",change);
    return()=>{query.removeEventListener?.("change",change);removeEventListener("resize",change);};
  },[]);
  return mobile;
}

type E=ReactPointerEvent<HTMLButtonElement>;
function capture(e:E) {
  e.preventDefault();e.stopPropagation();
  e.currentTarget.setPointerCapture(e.pointerId);
}
function release(e:E) {
  if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);
}

export function TouchControls(){
  const mobile=useTouchDevice();
  const menu=useUI(s=>s.menu),modal=useUI(s=>s.modal),atlas=useUI(s=>s.atlas),film=useUI(s=>s.film);
  useUI(s=>s.tick);
  const field=useFieldTask(s=>s.task);
  const active=mobile&&w.state==="playing"&&!menu&&!modal&&!atlas&&!film&&!field;
  const [more,setMore]=useState(false);
  const [mode,setMode]=useState<"normal"|"run"|"crouch">("normal");
  const [braking,setBraking]=useState(false);
  const [firing,setFiring]=useState(false);
  const [thumb,setThumb]=useState({x:0,y:0});
  const moveId=useRef<number|null>(null),actionId=useRef<number|null>(null);
  const fireOrigin=useRef({x:0,y:0});
  const car=!!w.player.car, peaceful=disarmed();

  useEffect(()=>{
    document.documentElement.classList.toggle("touch-device",mobile);
    return()=>document.documentElement.classList.remove("touch-device");
  },[mobile]);
  useEffect(()=>{
    cancelTouchControls();
    moveId.current=actionId.current=null;
    setMore(false);setMode("normal");setBraking(false);setFiring(false);setThumb({x:0,y:0});
    return cancelTouchControls;
  },[active,car]);
  // Browser chrome/orientation changes invalidate all pointer positions.
  useEffect(()=>{
    const reset=()=>{
      cancelTouchControls();moveId.current=actionId.current=null;
      setMode("normal");setBraking(false);setFiring(false);setThumb({x:0,y:0});
    };
    addEventListener("orientationchange",reset);
    addEventListener("blur",reset);
    return()=>{removeEventListener("orientationchange",reset);removeEventListener("blur",reset);};
  },[]);
  if(!active)return null;

  function resetPointers(){
    cancelTouchControls();moveId.current=actionId.current=null;
    setThumb({x:0,y:0});setMode("normal");setBraking(false);setFiring(false);
  }
  function run(code:string){
    setMore(false);
    // Pause/missions/inventory may alter world state during the event.
    if(["Escape","KeyM","KeyI","KeyJ","KeyQ","KeyH"].includes(code))resetPointers();
    performAction(code);
  }
  function changeMovement(e:E){
    const rect=e.currentTarget.getBoundingClientRect();
    const radius=rect.width*.36,x=e.clientX-rect.left-rect.width*.5,y=e.clientY-rect.top-rect.height*.5;
    const value=touchVector(x,y,radius);
    touchInput.active=true;
    touchInput.x=value.x;touchInput.y=value.y;
    const scale=Math.min(1,radius/Math.max(1,Math.hypot(x,y)));
    setThumb({x:x*scale,y:y*scale});
  }
  function stopMove(e:E){
    if(moveId.current!==e.pointerId)return;
    moveId.current=null;touchInput.active=false;touchInput.x=touchInput.y=0;
    setThumb({x:0,y:0});release(e);
  }
  function toggleMode(){
    const n=mode==="normal"?"run":mode==="run"?"crouch":"normal";
    setMode(n);touchInput.run=n==="run";touchInput.crouch=n==="crouch";
  }
  function stopAction(e:E,cancel=false) {
    if(actionId.current!==e.pointerId)return;
    actionId.current=null;touchInput.brake=false;
    setBraking(false);setFiring(false);stopTouchFire(cancel);release(e);
  }
  return <section className="touch-controls" aria-label="Сенсорное управление">
    <div className="touch-move">
      <div className="touch-move-mode"><button type="button" className="touch-mode" data-mode={car?"car":mode} onClick={toggleMode} disabled={car}>
        {car?"Руль / газ":mode==="normal"?"Шаг":mode==="run"?"Бег":"Скрытно"}
      </button>
      <button type="button" className="touch-lamp" disabled={car} aria-label="Фонарик" aria-pressed={w.flashlight&&!car}
        title={w.flashlight?"Выключить фонарик":"Включить фонарик"} onClick={()=>run("KeyU")}><Flashlight size={20}/></button></div>
      <button type="button" className="touch-stick" aria-label={car?"Руль и газ":"Джойстик движения"}
        onPointerDown={e=>{if(moveId.current!==null)return;capture(e);moveId.current=e.pointerId;changeMovement(e);}}
        onPointerMove={e=>{if(moveId.current===e.pointerId)changeMovement(e);}}
        onPointerUp={stopMove} onPointerCancel={stopMove} onLostPointerCapture={stopMove}>
        <ArrowUp className="touch-dir touch-up"/><ArrowDown className="touch-dir touch-down"/>
        <ArrowLeft className="touch-dir touch-left"/><ArrowRight className="touch-dir touch-right"/>
        <span className="touch-thumb" style={{transform:`translate(${thumb.x}px,${thumb.y}px)`}}/>
      </button>
    </div>

    <nav className="touch-tools" aria-label="Игровые меню">
      <button type="button" aria-label="Карта" onClick={()=>run("KeyM")}><MapIcon/> <span>Карта</span></button>
      <button type="button" aria-label="Журнал" onClick={()=>run("KeyJ")}><BookOpen/> <span>Журнал</span></button>
      <button type="button" aria-label="Дополнительные действия" aria-expanded={more} onClick={()=>{resetPointers();setMore(!more);}}><MoreHorizontal/> <span>Ещё</span></button>
      <button type="button" aria-label="Пауза" onClick={()=>run("Escape")}><Pause/> <span>Пауза</span></button>
    </nav>

    <div className="touch-actions">
      <button type="button" aria-label={car?"Выйти из машины":"Действие"} className="touch-action" onClick={()=>run("KeyE")}><Hand/><span>{car?"Выход":"Действие"}</span></button>
      <button type="button" aria-label="Цель и связь" className="touch-action" onClick={()=>run("KeyQ")}><Radio/><span>Цель</span></button>
      {!peaceful||car?<button type="button" className="touch-action touch-primary"
        data-held={car?braking:firing} aria-label={car?"Тормоз":"Огонь; потяните для прицеливания"}
        onPointerDown={e=>{
          if(actionId.current!==null)return;
          capture(e);actionId.current=e.pointerId;fireOrigin.current={x:e.clientX,y:e.clientY};
          if(car){touchInput.brake=true;setBraking(true);}
          else {beginTouchFire();setFiring(true);}
        }}
        onPointerMove={e=>{
          if(car||actionId.current!==e.pointerId)return;
          const dx=e.clientX-fireOrigin.current.x,dy=e.clientY-fireOrigin.current.y;
          if(Math.hypot(dx,dy)>8){
            const r=touchVector(dx,dy,58,0);
            setAimScreen(innerWidth/2+r.x*innerWidth*.42,innerHeight/2+r.y*innerHeight*.42);
          }
        }}
        onPointerUp={e=>stopAction(e)} onPointerCancel={e=>stopAction(e,true)} onLostPointerCapture={e=>stopAction(e,true)}
        ><Crosshair/><span>{car?"Тормоз":"Огонь"}</span></button>:null}
      {!peaceful&&!car?<button type="button" aria-label="Перезарядить" className="touch-action" onClick={()=>run("KeyR")}><RotateCcw/><span>Заряд</span></button>:null}
      {!peaceful&&car?<button type="button" aria-label="Заправить машину" className="touch-action" onClick={()=>run("KeyY")}><Backpack/><span>Топливо</span></button>:null}
    </div>
    {more&&<aside className="touch-extra" aria-label="Дополнительные действия">
      <div className="touch-extra-title">Действия <button onClick={()=>setMore(false)} aria-label="Закрыть действия">×</button></div>
      <p className="touch-help">Левый круг — ходьба / руль и газ. Нажмите на местность для прицела. Удерживайте огонь и тяните палец для смены направления.</p>
      {!peaceful&&<>
        {!car&&<div className="touch-weapons">{weapons.map((weapon,i)=><button key={i} aria-pressed={i===w.currentWeapon} onClick={()=>run("Digit"+(i+1))}>{weapon.name}</button>)}</div>}
        <div className="touch-extra-grid">{secondaryActions.map(([code,label])=><button key={code} onClick={()=>run(code)}>{label}</button>)}</div>
      </>}
      <button onClick={()=>run("KeyM")}>Открыть карту</button>
      <button onClick={()=>run("KeyJ")}>Журнал и маршрут</button>
    </aside>}
  </section>;
}
