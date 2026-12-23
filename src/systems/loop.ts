import {rememberVehicleStep,prepareVehicleFrame,resetVehiclePresentation} from "../engine/vehiclePresentation";
import {renderDoors,hideDoors} from "../engine/doorView";
import { updateWorldAudio } from "./worldAudio";
import { updateUrbanResidents } from "./urbanResidents";
import { cancelObservationWhenAway } from "./fieldOperations";
import { streamEntities } from "./entityStream";
import { SimulationClock } from "../config/simulationClock";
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
import { CHUNK, updateWorld } from "../engine/world";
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
addEventListener("visibilitychange",()=>{clock.reset();resetVehiclePresentation();previous=performance.now();});
export let autosave = 0;
// Основной игровой цикл

const clock=new SimulationClock();
function simulate(dt:number) {
    rememberVehicleStep();
    world.elapsed += dt;

    updateWeather(dt);
    world.groundWetness=groundWetnessStep(world.groundWetness,sky.rain,sky.storm,dt);
    if(!episodeActive(world.episode))updateZone();
    if(!peaceful(world.episode))updateVitals(dt);
    if (world.state !== "playing") return false;
    const previousX=world.player.x, previousZ=world.player.z;
    if (!updateEpisodeDrive(dt)) updatePlayer(dt);
    if (world.state !== "playing") return false;
    if(!world.survival && !world.ending) {
      const meters=Math.hypot(world.player.x-previousX,world.player.z-previousZ);
      if(world.player.car) world.journey.driven+=meters;
      else world.journey.walked+=meters;
    }
    cancelObservationWhenAway();
    // A cross-chunk movement must have collision data before another
    // substep; otherwise normal geometry/visibility work runs once per frame.
    if(Math.floor(previousX/CHUNK)!==Math.floor(world.player.x/CHUNK)||
       Math.floor(previousZ/CHUNK)!==Math.floor(world.player.z/CHUNK))updateWorld(false,false,true);
    streamEntities();
    updateCityLife(dt);
    trampleGrass(world.player.x-previousX,world.player.z-previousZ);
    updateIncendiary(dt);
    updateBrushes();
    if(world.state!=="playing")return false;
    if(episodeActive(world.episode)){
      updateEpisodePeople(dt);
      if(!peaceful(world.episode))updatePeople(dt,true);
    } else {
      approachBunker();
      approachVillageCamp();
      approachTrailCamps();
      updateUrbanResidents();
      updatePeople(dt);
    }
    if (world.state !== "playing") return false;
    if(!peaceful(world.episode))updateZombies(dt);
    if(world.state==="playing")updateAnimals(dt);

    if (world.state !== "playing") return false;

    updateDrops(dt);
    updateVehicleDebris(dt);
    updateParticles(dt);

    return true;
}
export let previous = performance.now();

export function loop(now: number) {
  requestAnimationFrame(loop);
  const frameTime=Math.max(0,(now-previous)/1000);
  previous=now;
  updateWorldAudio();
  if (world.state === "film") {
    clock.reset();
    resetVehiclePresentation();
    hideFallingLeaves();
    hideDoors();
    filmFrame(Math.min(frameTime,.2));
    return;
  }
  gamepad();
  if (world.state !== "playing") {clock.reset();resetVehiclePresentation();return;}
  if(!canAdvanceFrame()){
    clock.reset();
    resetVehiclePresentation();
    // Do not simulate before the first visible frame or while restoring GL.
    hideFallingLeaves();
    updateWorld();
    streamEntities(true);
    updateCityLife(0);
    updateCamera(0,true);
    renderModels();
    renderDoors();
    lighting();
    drawFrame();
    return;
  }
  adapt(frameTime);
  const elapsed=clock.advance(frameTime,simulate);
  if(world.state!=="playing"){clock.reset();resetVehiclePresentation();return;}
  prepareVehicleFrame(clock.interpolationAlpha,frameTime);
  // GPU updates, drawing and HUD publishing happen only once per frame,
  // even when a slow renderer needs several simulation ticks to catch up.
  flushTrampledGrass();
  const terrainRebuilt=refreshRuts();
  updateWorld(!terrainRebuilt&&frameTime<.045,!terrainRebuilt);
  updateCamera(Math.min(frameTime,.2));
  updateFallingLeaves();
  renderModels();
  renderDoors();
  updateHUD(elapsed);
  if((autosave+=elapsed)>=balance.saveInterval){
    save();
    autosave=0;
  }
  lighting();
  drawFrame();
}
requestAnimationFrame(loop);
