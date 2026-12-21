import { playFilm } from "../engine/cinema";
import { meet } from "./survivors";
import { del } from "idb-keyval";

import { route } from "../config/route";
import { generate } from "../engine/region";
import { useUI, show } from "../ui/store";
import { updateWorld } from "../engine/world";
import { createCar } from "../systems/vehicles";
import { spawnZombie } from "../systems/infected";
import { updateCamera } from "../engine/camera";
import { goal, journal } from "../systems/radio";
import { notify } from "../systems/hud";
import { slot, saved, save, restore } from "../systems/save";
import { world } from "../engine/state";
export function startGame(resuming: boolean) {
  if (!world.audio) {
    try {
      const Audio = window.AudioContext;

      world.audio = new Audio();
    } catch (e) {}
  }

  if (world.audio) world.audio.resume();

  world.state = "playing";

  useUI.setState({ menu: false });

  if (!resuming && world.zombies.length === 0) {
    for (let i = 0; i < 2; i++) spawnZombie();
  }

  notify(goal()?.title || world.ending || "ВЫЖИВИ КАК МОЖНО ДОЛЬШЕ");
}

export function gameOver() {
  if (world.state === "dead") return;
  world.state = "dead";
  if (!world.survival) {
    try {
      localStorage.removeItem(slot);
      localStorage.removeItem("ds.save.1");
    } catch {}
    void del(slot).catch(() => {});
  }
  world.mouseDown = false;

  world.record = Math.max(world.record, world.kills);

  try {
    localStorage.setItem("deadBlocksRecord", String(world.record));
  } catch (e) {}
  show(
    "Вы погибли",
    "Волна " +
      world.wave +
      "   ·   Сбито " +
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
  world.survival = free;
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
        fires: [],
        resting: [],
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

  createInitialCar(load && saved!.layout >= 4);
  meet();
  updateWorld();
  updateCamera(0, true);
  startGame(load);
  if (!free && !load) {
    save();
    playFilm(0, journal);
  }
}
export function createInitialCar(load: boolean) {
  if (!load) {
    world.player.x = route[0].x;
    world.player.z = route[0].z + 11;
    createCar(world.player.x + 3, world.player.z + 1, 0xcf4035, 0);
  }
}
