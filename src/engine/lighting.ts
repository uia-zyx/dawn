import {streetEmitter} from "./streetFixture";
import {seedKey} from "./scenery";
import {peaceful} from "../config/episode";
import {updateHeightFog} from "./heightFog";
import {vehicleRenderPose} from "./vehiclePresentation";
import {cinematicGrade} from "../config/cinematicGrade";
import { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import { plantShadowMesh } from "./plantLayer";
import { Light } from "@babylonjs/core/Lights/light";
import { localLightPower, outdoorEnergy } from "../config/physicalLighting";
import { updateSkyEnvironment } from "./skyIBL";
import { ImageProcessingConfiguration } from "@babylonjs/core/Materials/imageProcessingConfiguration";
import { updateContactShadows, suspendContactShadows } from "./contactShade";
import { cloudLighting } from "../config/cloudCover";
import { suspendCloudShadows, updateCloudShadows } from "./cloudShadows";
import { sunlightDirection } from "../config/valleyLight";
import {survivingLamps,carNoseTail} from "../config/vehicleArt";
import {emptyPanels} from "../config/vehiclePhysics";
import { terrainLight } from "../config/terrainLight";
import { ColorCurves } from "@babylonjs/core/Materials/colorCurves";
import { waterDepth } from "./river";
import { playerHeight } from "./stairs";
import { sky } from "./skyState";
import {LocalPointLight} from "./streetOptics";
import { SpotLight } from "@babylonjs/core/Lights/spotLight";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { scene, sun, ambient, setSunAnchor,setVegetationSunCasters,lowPower,graphics,structures } from "./render";
import { world as w } from "./state";
import { elevation } from "./region";
import { chunks } from "./world";
import { dist } from "./math";
import {flashlightOptics,flashlightPose} from "../config/flashlight";

const torches = Array.from({length:lowPower?1:3},(_,i)=>new LocalPointLight("lamp" + i, Vector3.Zero(), scene));
const headlight = new SpotLight(
  "headlights",
  Vector3.Zero(),
  Vector3.Forward(),
  // Fade out before the shader cutoff, without a visible beam mesh.
  1.35,
  2,
  scene,
);
headlight.range = 26;
headlight.innerAngle=.68;
headlight.falloffType=Light.FALLOFF_GLTF;
headlight.radius=.18;
headlight.renderPriority=2;
headlight.intensity=0;
headlight.shadowMinZ=.16;
headlight.shadowMaxZ=28;
let localShadow:ShadowGenerator|undefined;
// High quality only: one bounded shadow pass for both kinds of spot light,
// never another point light or an extra fullscreen effect.
export function flashlightShadow(){
  if(graphics.active!=="high")return undefined;
  if(!localShadow){
    localShadow=new ShadowGenerator(768,headlight);
    localShadow.usePercentageCloserFiltering=true;
    localShadow.filteringQuality=ShadowGenerator.QUALITY_MEDIUM;
    localShadow.bias=.0012;
    localShadow.normalBias=.028;
    localShadow.setDarkness(.56);
    const map=localShadow.getShadowMap()!;
    // Babylon omits SHADOW defines for an empty caster list. Keep the
    // existing shared structural batch as a stable sentinel while off.
    // The target refreshes only once during inactivity.
    map.renderList=[structures.mesh];
    map.refreshRate=0;
  }
  return localShadow;
}
function updateSpotShadow(){
  const generator=flashlightShadow();
  if(!generator)return;
  const map=generator.getShadowMap()!;
  const active=headlight.intensity>.01&&scene.shadowsEnabled&&w.shadows;
  if(!active){
    if(map.refreshRate!==0){map.refreshRate=0;map.renderList=[structures.mesh];}
    return;
  }
  if(map.refreshRate!==1)map.refreshRate=1;
  const {x,z}=headlight.position;
  // Only chunks with an AABB touching the beam can cast a local shadow.
  // Limit cost regardless of the size of the procedural world.
  const near=Array.from(chunks.values()).filter(c=>c.visualReady&&
    Math.hypot(Math.max(c.x0-x,0,x-c.x0-32),Math.max(c.z0-z,0,z-c.z0-32))<headlight.range)
    .sort((a,b)=>Math.hypot(a.x0+16-x,a.z0+16-z)-Math.hypot(b.x0+16-x,b.z0+16-z)).slice(0,6);
  const list=map.renderList??(map.renderList=[]);list.length=0;
  list.push(structures.mesh);
  for(const c of near){
    if(c.batch?.mesh.isEnabled())list.push(c.batch.mesh);
    const plants=plantShadowMesh(c);
    if(plants?.isEnabled())list.push(plants);
  }
}
let walkingSpot=false;
for(const lamp of torches){
  lamp.falloffType=Light.FALLOFF_GLTF;
  lamp.radius=.32;
  lamp.intensity=0;
}
headlight.diffuse = Color3.FromHexString("#ffe5ae");

// Keep the same enabled light topology throughout gameplay. An inactive
// slot has intensity zero, so a change of time, gunshot or flashlight state
// cannot trigger another variant of every PBR shader.
const reduceCloudMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const grade = new ColorCurves();
grade.globalSaturation = 20;
grade.shadowsHue = 210;
grade.shadowsDensity = 10;
grade.highlightsHue = 43;
grade.highlightsDensity = 16;
grade.highlightsSaturation = 3;
let gradingInitialized = false;
function gradeGameplay(exposure: number, mood:ReturnType<typeof cinematicGrade>) {
  const processing = scene.imageProcessingConfiguration;
  if (!gradingInitialized) {
    processing.colorCurves = grade;
    processing.colorCurvesEnabled = true;
    processing.toneMappingEnabled = true;
    processing.toneMappingType=ImageProcessingConfiguration.TONEMAPPING_ACES;
    gradingInitialized = true;
  }
  if(grade.globalSaturation!==mood.saturation)grade.globalSaturation=mood.saturation;
  if(grade.shadowsHue!==mood.shadowHue)grade.shadowsHue=mood.shadowHue;
  if(grade.shadowsDensity!==mood.shadowDensity)grade.shadowsDensity=mood.shadowDensity;
  if(grade.highlightsHue!==mood.highlightHue)grade.highlightsHue=mood.highlightHue;
  if(grade.highlightsDensity!==mood.highlightDensity)grade.highlightsDensity=mood.highlightDensity;
  processing.exposure=exposure*mood.exposureAdjustment;
  processing.contrast=mood.contrast;
}

export function lighting() {
  const p = w.player,
    t = w.elapsed;
  const weatherCloud=Math.max(sky.storm,sky.rain*.83,sky.snow*.60);
  const palette=terrainLight(w.dayTime,sky.light,weatherCloud);
  const light=outdoorEnergy(w.dayTime,weatherCloud,sky.light);
  const { sun: sunAbove, night } = palette;
  updateCloudShadows(scene, cloudLighting(t, sunAbove, sky.storm, sky.rain, sky.snow,
    w.lightning, w.shadows, reduceCloudMotion.matches));
  updateContactShadows(scene);
  updateHeightFog(scene);
  ambient.diffuse.set(...palette.sky);
  ambient.groundColor.set(...palette.bounce);
  sun.diffuse.set(...palette.key);
  const direction = sunlightDirection(w.dayTime);
  // There is no useful detailed sun shadow at night. Hysteresis avoids
  // recompiling variants around dawn/dusk; street/head lights remain active.
  const castSun=scene.shadowsEnabled&&w.shadows&&(sun.shadowEnabled?light.key>.34:light.key>.48);
  if(sun.shadowEnabled!==castSun)sun.shadowEnabled=castSun;
  setSunAnchor(p.x, elevation(p.x,p.z)+Math.min(9,playerHeight()*.6), p.z, direction.x, direction.y, direction.z);
  if(graphics.active==="high"){
    const casters=castSun?Array.from(chunks.values()).filter(c=>c.visualReady)
      .sort((a,b)=>Math.hypot(a.x0+16-p.x,a.z0+16-p.z)-Math.hypot(b.x0+16-p.x,b.z0+16-p.z))
      .slice(0,4).flatMap(c=>{const mesh=plantShadowMesh(c);return mesh?.isEnabled()?[mesh]:[];}):[];
    setVegetationSunCasters(casters);
  }
  // Physically based energy balance: use diffuse sky irradiance and
  // reflected environment, rather than washing the direct sun out with
  // another bright flat fill source. Strong key + soft cool bounce.
  updateSkyEnvironment(scene,w.dayTime,Math.max(sky.storm,sky.rain*.83,sky.snow*.60));
  scene.environmentIntensity=light.environment;
  ambient.intensity=light.fill+w.lightning*.8;
  sun.intensity=light.key+w.lightning*3.1;
  const blend = palette.haze;
  scene.fogColor.set(
    scene.fogColor.r*(1-blend)+palette.hazeTint[0]*blend,
    scene.fogColor.g*(1-blend)+palette.hazeTint[1]*blend,
    scene.fogColor.b*(1-blend)+palette.hazeTint[2]*blend,
  );
  scene.clearColor.set(scene.fogColor.r,scene.fogColor.g,scene.fogColor.b,1);
  gradeGameplay(light.exposure, cinematicGrade(w.dayTime,weatherCloud));
  const sources: {x:number;z:number;y:number;power:number;until:number;baseY?:number;streetHood?:boolean}[] = w.fires
    .filter((f) => f.until>t&&(f.start===undefined||f.start<=t)&&dist(f,p)<32)
    .flatMap(f=>{
      // No per-frame sort: reduce directly to the nearest live tile.
      const near=f.cells?.reduce<{x:number;z:number}|undefined>((best,c)=>
        t-c.born<4&&(!best||dist(c,p)<dist(best,p))?c:best,undefined)??(f.cells?.length?undefined:f);
      if(!near)return [];
      if(dist(near,p)>=18)return [];
      return [{...f,x:near.x,z:near.z,y:1.2,power:localLightPower("fire",1+.13*Math.sin(t*19))}];
    });
  for(const car of w.cars)
    if((car.fire??0)>0 && dist(car,p)<16 && waterDepth(car)<=.10)
      sources.push({x:car.x+Math.sin(car.angle)*1.13,z:car.z+Math.cos(car.angle)*1.13,
        y:1.04,power:localLightPower("fire",1.3+.21*Math.sin(t*23+car.x)),until:0});

  if (night>.015){
    const seed=seedKey(w.seed),quiet=peaceful(w.episode);
    for (const chunk of chunks.values())
      for (const o of chunk.objects)
        if ((o.type === "lamp" || o.type === "parkLamp" || o.type === "lighthouse") && dist(o, p) < 19 && o.hp>0){
          const emitter=streetEmitter(o,seed,quiet,elevation);
          if(emitter)sources.push({...emitter,streetHood:o.type!=="lighthouse",power:localLightPower("street",night),until:0});
        }
  }
  sources.sort((a, b) => dist(a, p) - dist(b, p));
  if (w.flash > 0)
    sources.unshift({
      x: p.x + Math.sin(p.angle),
      z: p.z + Math.cos(p.angle),
      y: 1.5 + playerHeight(),
      power: localLightPower("flash"),
      until: 0,
    });
  torches.forEach((lamp, i) => {
    const f = sources[i];
    lamp.intensity = f?.power ?? 0;
    lamp.streetHood=f?.streetHood??false;
    if (!f) return;
    lamp.position.set(f.x, (f.baseY??elevation(f.x, f.z)) + f.y, f.z);
    lamp.range = f.y > 3 ? 15 : 9;
    if(f.y>3)lamp.diffuse.set(1,.83,.57);
    else lamp.diffuse.set(1,.52,.19);
  });
  // Vehicle beam and personal flashlight are mutually exclusive. Reuse
  // one SpotLight so toggling it introduces neither geometry nor light
  // permutations; low profile retains only four stable light slots.
  const walking=!p.car&&w.flashlight;
  if(walking!==walkingSpot){
    walkingSpot=walking;
    headlight.angle=walking?flashlightOptics.angle:1.35;
    headlight.innerAngle=walking?flashlightOptics.innerAngle:.68;
    headlight.range=walking?flashlightOptics.range:26;
    headlight.radius=walking?flashlightOptics.radius:.18;
    headlight.diffuse.set(1,walking?.98:.90,walking?.91:.68);
  }
  if(walking){
    const pose=flashlightPose(p.x,p.z,p.angle,playerHeight(),elevation);
    headlight.position.set(pose.x,pose.y,pose.z);
    headlight.direction.set(pose.dx,pose.dy,pose.dz);
    headlight.intensity=localLightPower("flashlight");
  }else if(p.car){
    const beam=survivingLamps(p.car).front,lamps=Number(beam[0])+Number(beam[1]);
    headlight.intensity=localLightPower("headlight", lamps*Math.max(night,sky.storm*.42));
    const car=vehicleRenderPose(p.car);
    const s = Math.sin(car.angle),
      c = Math.cos(car.angle);
    const end=carNoseTail(car.panels??emptyPanels()).nose;
    const side=lamps===1?(beam[0]?-.63:.63):0;
    headlight.position.set(car.x+end*s+side*c,elevation(car.x,car.z)+.84+(car.heightOffset??0),car.z+end*c-side*s);
    const lookAhead = 8;
    const rise = elevation(car.x + lookAhead * s, car.z + lookAhead * c)
      - elevation(car.x, car.z);
    const pitch = Math.max(-0.45, Math.min(0.24, rise / lookAhead - 0.12));
    headlight.direction.set(s, pitch, c).normalize();
  }else headlight.intensity=0;
  updateSpotShadow();
}

// Skip inactive gameplay sources during a cut so they cannot occupy the
// block material's limited light slots ahead of the cinematic key and fill.
export function suspendGameplayLights() {
  const restoreClouds = suspendCloudShadows();
  const restoreContacts = suspendContactShadows();
  const sources = [...torches, headlight];
  const enabled = sources.map(source => source.isEnabled());
  for (const source of sources) source.setEnabled(false);
  return () => {
    restoreClouds();
    restoreContacts();
    sources.forEach((source, i) => source.setEnabled(enabled[i]));
  };
}
