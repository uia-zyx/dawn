import { useUI, show } from "../ui/store";
import { updateWorld } from "../engine/world";
import { createCar } from "../systems/vehicles";
import { spawnZombie } from "../systems/infected";
import { updateCamera } from "../engine/camera";
import { goal, journal } from "../systems/radio";
import { notify } from "../systems/hud";
import { saved, save, restore } from "../systems/save";
import { world } from "../engine/state";
export function startGame() {
  if (!world.audio) {
    try {
      const Audio = window.AudioContext;

      world.audio = new Audio();
    } catch (e) {}
  }

  if (world.audio) world.audio.resume();

  world.state = "playing";

  useUI.setState({ menu: false });

  if (world.zombies.length === 0) {
    for (let i = 0; i < 8; i++) spawnZombie();
  }

  notify(goal()?.title || world.ending || "ВЫЖИВИ КАК МОЖНО ДОЛЬШЕ");
}

export function gameOver() {
  world.state = "dead";
  world.mouseDown = false;

  world.record = Math.max(world.record, world.kills);

  try {
    localStorage.setItem("deadBlocksRecord", String(world.record));
  } catch (e) {}
  show(
    "Вы погибли",
    "Волна " +
      world.wave +
      "   ·   Убито " +
      world.kills +
      "\nРекорд за одну жизнь — " +
      world.record,
    [["В главное меню", () => location.reload()]],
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
  useUI.setState({ menu: false, paused: false });
}
export function launch(load: boolean, free = false) {
  world.survival = free;
  if (!free) {
    world.difficulty = 1;
    world.seed = "dawn";
    world.weatherIndex = 0;
  }
  if (load) restore(saved!);
  createInitialCar(load);
  updateWorld();
  updateCamera(0, true);
  startGame();
  if (!free && !load) {
    save();
    journal();
  }
}
export function createInitialCar(load: boolean) {
  if (!load) createCar(7, 5, 0xcf4035, 0);
}
