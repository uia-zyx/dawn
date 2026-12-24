import {clearTireTracks} from "../engine/tireTracks";
import { recoverInfillRestore } from "./infillRestore";
import { resetEntityStream, streamEntities } from "./entityStream";
import { ensureDachaCar } from "./dachaDrive";
import { clearSeat } from "./seat";
import { introControlled, placeEpisodePeople, placeEpisodePlayer } from "./episode";
import { planEpisode } from "../engine/episodeLayout";
import { initializeWeatherView } from "./weather";
import { expedition } from "../engine/region";
import { onExpedition, provision } from "./expedition";
import { queueScene, playQueuedScene } from "./scenePersistence";
import { sceneDestination } from "../config/pendingScene";
import { meet } from "./survivors";

import { route } from "../config/route";
import { generate } from "../engine/region";
import { useUI, show } from "../ui/store";
import { updateWorld } from "../engine/world";
import { createCar } from "../systems/vehicles";
import { updateCamera } from "../engine/camera";
import { goal, journal } from "../systems/radio";
import { notify } from "../systems/hud";
import { slot, saved, save, restore, resetSaveJournal, clearCheckpoint, lastCheckpoint, restoreCheckpoint } from "../systems/save";
import { world } from "../engine/state";
import {recoverAudioContext} from "../config/audioContext";

export function unlockGameAudio(){
  world.audio=recoverAudioContext(world.audio,()=>{
    const Audio=window.AudioContext??(window as Window&{webkitAudioContext?:typeof AudioContext}).webkitAudioContext;
    return Audio?new Audio():undefined;
  });
}
export function startGame(_resuming: boolean) {
  unlockGameAudio();

  world.state = "playing";

  useUI.setState({ menu: false });

  notify(goal()?.title || world.ending || "ВЫЖИВИ КАК МОЖНО ДОЛЬШЕ");
}

function continueOrdinary(){
  try{sessionStorage.setItem("ds.resumeSave","true");}catch{}
  location.reload();
}
export function gameOver() {
  if (world.state === "dead") return;
  world.state = "dead";
  const checkpoint=!world.survival&&lastCheckpoint();
  if(checkpoint){
    world.mouseDown=false;
    show(onExpedition()?"Экспедиция прервана":"Вы погибли",
      "Контрольная точка: "+checkpoint.title+"\nВозвращение восстановит состояние мира, припасы и решения на этой точке. Автосохранение останется нетронутым, пока вы не выберете восстановление.",[
      ["Вернуться к контрольной точке",()=>{void restoreCheckpoint().then(ok=>{if(!ok){world.state="playing";gameOver();}})}],
      ["Продолжить с обычного сохранения",continueOrdinary],
      ["С начала · "+world.seed,()=>show("Начать заново?","Текущая кампания и её контрольная точка будут заменены.",[
        ["Начать заново",()=>{sessionStorage.setItem("ds.restart",JSON.stringify([world.seed,false,world.difficulty]));location.reload()}],
        ["Назад",()=>{world.state="playing";gameOver()}],
      ])],
    ]);
    return;
  }
  if (onExpedition()) {
    const last = expedition[world.journey.choices.length - 1];
    show(
      "Экспедиция прервана",
      "Можно продолжить с последнего обслуженного поста. Решения и пройденный путь сохраняются.",
      [
        [
          "Вернуться на последний пост",
          () => {
            const point = last ?? route[12],
              vehicle = world.player.car;
            if (vehicle) vehicle.speed = vehicle.vx = vehicle.vz = 0;
            world.player.car = null;
            world.player.x = point.x;
            world.player.z = point.z;
            world.player.hp = 75;
            world.player.stamina = 100;
            world.player.invincible = 10;
            world.floor = 1;
            world.lift = 0;
            world.journey.stage = 0;
            provision(last);
            updateWorld();
            updateCamera(0, true);
            save();
            resumeGame();
          },
        ],
      ],
    );
    return;
  }
  if(introControlled()&&!world.survival){
    show("Попытка прервана","Возвращаемся к последнему сохранённому моменту эпизода.",[
      ["Продолжить с сохранения",continueOrdinary],
    ]);
    return;
  }
  // Ordinary campaign autosave is retained on death; only an explicit restart replaces it.
  world.mouseDown = false;

  world.record = Math.max(world.record, world.kills);

  try {
    localStorage.setItem("deadBlocksRecord", String(world.record));
  } catch (e) {}
  show(
    "Вы погибли",
    "Заражённых сбито: " +
      world.kills +
      "\nРекорд за одну жизнь — " +
      world.record,
    [
      [
        "С начала · " + world.seed,
        () => {
          sessionStorage.setItem(
            "ds.restart",
            JSON.stringify([world.seed, world.survival, world.difficulty]),
          );
          location.reload();
        },
      ],
      ...(!world.survival&&saved?[["Продолжить с обычного сохранения",continueOrdinary] as [string,()=>void]]:[]),
    ],
  );
}
export function pauseGame() {
  world.state = "paused";
  world.mouseDown = false;
  save();
  useUI.setState({ menu: true, paused: true });
}
export function resumeGame() {
  unlockGameAudio();
  world.state = "playing";
  useUI.setState({ menu: false, paused: false, atlas: false });
}
export function launch(load: boolean, free = false) {
  clearSeat();
  resetEntityStream();
  if(!load){resetSaveJournal();clearTireTracks();}
  if(!load&&!free)clearCheckpoint();
  world.survival = free;
  if(!load){world.pet=undefined;world.flashlight=false;world.pendingScene=undefined;}
  if(!load){world.episode=free?null:{step:0,morning:false};world.groundWetness=0;world.mud=0;world.footSink=0;}
  if (!free) {
    world.difficulty = 1;

    world.dayTime = 16.1;
    world.weatherIndex = 0;
  }

  if (load) {
    const s = saved!;
    if (s.layout < 4) {
      try {
        localStorage.setItem(slot + ".backup", JSON.stringify(s));
      } catch {}
      restore({
        ...s,
        damage: [],
        collected: [],
        destroyed: [],
        openDoors: [],
        cuts: [],
        ruts: [],
        tireTracks: [],
        fires: [],
        resting: [],
        restingPacked: [],
        zombies: [],
        cars: [],
        generated: [],
        drops: [],
      });
    } else restore(s);
  }
  if (!free)
    try {
      localStorage.setItem("ds.seed", world.seed);
    } catch {}

  world.front = world.weatherIndex;
  generate(world.seed);
  if(world.episode)planEpisode(world.seed,world.episode.step>=2);

  if(introControlled()) {
    if(load)placeEpisodePeople();else placeEpisodePlayer();
    ensureDachaCar();
  } else {
    createInitialCar(load && saved!.layout >= 4);
    meet();
  }
  updateWorld();
  if(load&&recoverInfillRestore())updateWorld();
  streamEntities(true);
  initializeWeatherView();
  updateCamera(0, true);
  startGame(load);
  if (!free && load && !lastCheckpoint() && world.player.hp>=20) save(true);
  if (!free && load && world.pendingScene) {
    const id=world.pendingScene.id;
    playQueuedScene(id,sceneDestination(id)==="journal"?journal:resumeGame);
  }
  if (!free && !load) {
    if(!introControlled())queueScene(0);
    save();
    if(introControlled())notify("ЭПИЗОД 1 · СХОДИТЕ НА РАБОТУ");
    else playQueuedScene(0, journal);
  }
}
export function createInitialCar(load: boolean) {
  if (!load) {
    world.player.x = route[0].x;
    world.player.z = route[0].z + 11;
    createCar(world.player.x + 3, world.player.z + 1, 0xcf4035, 0);
  }
}
