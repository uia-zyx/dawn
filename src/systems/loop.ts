import { hideFallingLeaves, updateFallingLeaves } from "../engine/leafFlight";
import { updateAnimals } from "./animals";
import { updateIncendiary } from "./incendiary";
import { updateCityLife } from "./cityLife";
import { episodeActive, peaceful } from "../config/episode";
import { updateEpisodeDrive, updateEpisodePeople } from "./episode";
import { refreshRuts } from "./mudRuts";
import { canAdvanceFrame, drawFrame } from "../engine/frame";
import { filmFrame } from "../engine/cinema";
import { updatePeople } from "./survivors";
import { approachBunker } from "./bunkers";
import { approachTrailCamps } from "./encounterCamps";
import { approachVillageCamp } from "./villageCamp";
import { trampleGrass, flushTrampledGrass, updateBrushes } from "./grassAction";
import { lighting } from "../engine/lighting";
import { updateZone } from "./anomalies";
import { gamepad } from "./gamepad";
import { balance } from "../config/balance";
import { updateVitals } from "./survival";
import { scene, adapt } from "../engine/render";
import { updateWorld } from "../engine/world";
import { updateParticles } from "../systems/particles";
import { updatePlayer } from "../systems/player";
import { updateZombies } from "../systems/infected";
import { updateDrops } from "../systems/drops";
import { updateVehicleDebris } from "./vehicles";
import { groundWetnessStep } from "../config/offroad";
import { sky, updateWeather } from "../systems/weather";
import { renderModels } from "../engine/models";
import { updateCamera } from "../engine/camera";
import { updateHUD } from "../systems/hud";
import { save } from "../systems/save";
import { world } from "../engine/state";
addEventListener("pagehide", () => {
  if (world.state === "playing" || world.state === "reading") save();
});
scene.shadowsEnabled = world.shadows;
export let autosave = 0;
// Основной игровой цикл

export let previous = performance.now();

export function loop(now: number) {
  requestAnimationFrame(loop);

  if (world.state === "playing") adapt((now - previous) / 1000);
  let dt = Math.min(0.04, (now - previous) / 1000);
  const dtFilm = (now - previous) / 1000;
  previous = now;

  if (world.state === "film") {
    hideFallingLeaves();
    filmFrame(dtFilm);
    return;
  }
  gamepad();
  if (world.state === "playing") {
    if(!canAdvanceFrame()){
      // No damage, movement or world clock while the first visible frame
      // is being prepared. Keep rendering so shader compilation can finish.
      hideFallingLeaves();
      updateWorld();
      updateCityLife(0);
      updateCamera(0,true);
      renderModels();
      lighting();
      drawFrame();
      return;
    }
    world.elapsed += dt;

    updateWeather(dt);
    world.groundWetness=groundWetnessStep(world.groundWetness,sky.rain,sky.storm,dt);
    if(!episodeActive(world.episode))updateZone();
    if(!peaceful(world.episode))updateVitals(dt);
    if (world.state !== "playing") return;
    const previousX=world.player.x, previousZ=world.player.z;
    if (!updateEpisodeDrive(dt)) updatePlayer(dt);
    if (world.state !== "playing") return;
    if(!world.survival && !world.ending) {
      const meters=Math.hypot(world.player.x-previousX,world.player.z-previousZ);
      if(world.player.car) world.journey.driven+=meters;
      else world.journey.walked+=meters;
    }
    updateWorld();
    updateCityLife(dt);
    trampleGrass(world.player.x-previousX,world.player.z-previousZ);
    flushTrampledGrass();
    refreshRuts();
    updateIncendiary(dt);
    updateBrushes();
    if(world.state!=="playing")return;
    if(episodeActive(world.episode)){
      updateEpisodePeople(dt);
      if(!peaceful(world.episode))updatePeople(dt,true);
    } else {
      approachBunker();
      approachVillageCamp();
      approachTrailCamps();
      updatePeople(dt);
    }
    if (world.state !== "playing") return;
    if(!peaceful(world.episode))updateZombies(dt);
    if(world.state==="playing")updateAnimals(dt);

    if (world.state !== "playing") return;

    updateDrops(dt);
    updateVehicleDebris(dt);
    updateParticles(dt);

    updateCamera(dt);
    updateFallingLeaves();
    renderModels();
    updateHUD(dt);
    if ((autosave += dt) >= balance.saveInterval) {
      save();
      autosave = 0;
    }
    lighting();
    drawFrame();
  }
}

requestAnimationFrame(loop);
