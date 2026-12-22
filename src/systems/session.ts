import { recoverInfillRestore } from "./infillRestore";
import { resetEntityStream, streamEntities } from "./entityStream";
import { ensureDachaCar } from "./dachaDrive";
import { clearSeat } from "./seat";
import { introControlled, placeEpisodePeople, placeEpisodePlayer } from "./episode";
import { planEpisode } from "../engine/episodeLayout";
import { initializeWeatherView } from "./weather";
import { expedition } from "../engine/region";
import { onExpedition, provision } from "./expedition";
import { playFilm } from "../engine/cinema";
import { meet } from "./survivors";

import { route } from "../config/route";
import { generate } from "../engine/region";
import { useUI, show } from "../ui/store";
import { updateWorld } from "../engine/world";
import { createCar } from "../systems/vehicles";
import { updateCamera } from "../engine/camera";
import { goal, journal } from "../systems/radio";
import { notify } from "../systems/hud";
import { slot, saved, save, restore, discardGameSave, resetSaveJournal } from "../systems/save";
import { world } from "../engine/state";
export function startGame(_resuming: boolean) {
  if (!world.audio) {
    try {
      const Audio = window.AudioContext;

      world.audio = new Audio();
    } catch (e) {}
  }

  if (world.audio) world.audio.resume();

  world.state = "playing";

  useUI.setState({ menu: false });

  notify(goal()?.title || world.ending || "ВЫЖИВИ КАК МОЖНО ДОЛЬШЕ");
}

export function gameOver() {
  if (world.state === "dead") return;
  world.state = "dead";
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
      ["Продолжить с сохранения",()=>location.reload()],
    ]);
    return;
  }
  if(!world.survival)discardGameSave();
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
  world.state = "playing";
  useUI.setState({ menu: false, paused: false, atlas: false });
}
export function launch(load: boolean, free = false) {
  clearSeat();
  resetEntityStream();
  if(!load)resetSaveJournal();
  world.survival = free;
  if(!load)world.pet=undefined;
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
  if (!free && !load) {
    save();
    if(introControlled())notify("ЭПИЗОД 1 · СХОДИТЕ НА РАБОТУ");
    else playFilm(0, journal);
  }
}
export function createInitialCar(load: boolean) {
  if (!load) {
    world.player.x = route[0].x;
    world.player.z = route[0].z + 11;
    createCar(world.player.x + 3, world.player.z + 1, 0xcf4035, 0);
  }
}
