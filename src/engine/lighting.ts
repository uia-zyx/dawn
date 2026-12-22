import { cloudLighting } from "../config/cloudCover";
import { suspendCloudShadows, updateCloudShadows } from "./cloudShadows";
import { valleyLight, sunlightDirection } from "../config/valleyLight";
import { waterDepth } from "./river";
import { playerHeight } from "./stairs";
import { sky } from "../systems/weather";
import { PointLight } from "@babylonjs/core/Lights/pointLight";
import { SpotLight } from "@babylonjs/core/Lights/spotLight";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { scene, sun, ambient, setSunAnchor } from "./render";
import { world as w } from "./state";
import { elevation } from "./region";
import { chunks } from "./world";
import { dist } from "./math";

const torches = [0, 1, 2].map(
  (i) => new PointLight("lamp" + i, Vector3.Zero(), scene),
);
const headlight = new SpotLight(
  "headlights",
  Vector3.Zero(),
  Vector3.Forward(),
  1.15,
  3,
  scene,
);
headlight.range = 19;
headlight.diffuse = Color3.FromHexString("#ffe5ae");

const lastTorch=[-Infinity,-Infinity,-Infinity];
let lastHeadlight=-Infinity;
function keepLight(light:PointLight|SpotLight,active:boolean){
  if(light.isEnabled()!==active)light.setEnabled(active);
}
const reduceCloudMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
export function lighting() {
  const p = w.player,
    t = w.elapsed;
  const palette=valleyLight(w.dayTime,Math.max(sky.storm,sky.rain*.7,sky.snow*.52));
  const {sun:sunAbove,sunset,warmth:warm,dark:night}=palette;
  updateCloudShadows(scene, cloudLighting(t, sunAbove, sky.storm, sky.rain, sky.snow,
    w.lightning, w.shadows, reduceCloudMotion.matches));
  ambient.diffuse.set(.90-night*.29+warm*.025, .94-night*.22, 1);
  ambient.groundColor.set(.41+warm*.10,.43+warm*.025,.49-warm*.045);
  sun.diffuse.set(1-night*.43,.96-night*.12-warm*.24,.84+night*.16-warm*.43);
  const direction=sunlightDirection(w.dayTime);
  setSunAnchor(p.x,elevation(p.x,p.z)+Math.min(9,playerHeight()*.6),p.z,direction.x,direction.y,direction.z);
  const day=Math.max(.08+sunset*.44,Math.min(1,sunAbove*1.48));
  ambient.intensity=(1-night)*(.42+day*sky.light*.40+sunset*.31)
    +night*.36+w.lightning*1.4;
  sun.intensity=night*.24+(1-night)*(day*sky.light*.98+warm*.45)+w.lightning*3;
  // Real distant geometry and weather receive a warm valley haze.
  // No image plane or background photograph is used in the playable world.
  const blend=sunset*.39+warm*.08;
  scene.fogColor.set(
    scene.fogColor.r*(1-blend)+.62*blend,
    scene.fogColor.g*(1-blend)+.31*blend,
    scene.fogColor.b*(1-blend)+.29*blend,
  );
  scene.clearColor.set(scene.fogColor.r,scene.fogColor.g,scene.fogColor.b,1);
  scene.imageProcessingConfiguration.contrast=1.055+warm*.07;
  scene.imageProcessingConfiguration.exposure=1.03+night*.10+sunset*.14;
  const sources = w.fires
    .filter((f) => (f.start===undefined||f.start<=t)&&dist(f, p) < 18)
    .map((f) => ({ ...f, y: 1.2, power: 4 + 0.45 * Math.sin(t * 19) }));
  for(const car of w.cars)
    if((car.fire??0)>0 && dist(car,p)<16 && waterDepth(car)<=.10)
      sources.push({x:car.x+Math.sin(car.angle)*1.13,z:car.z+Math.cos(car.angle)*1.13,
        y:1.04,power:4.7+.9*Math.sin(t*23+car.x),until:0});

  if (night)
    for (const chunk of chunks.values())
      for (const o of chunk.objects)
        if ((o.type === "lamp" || o.type === "parkLamp" || o.type === "lighthouse") && dist(o, p) < 19)
          sources.push({
            x: o.x - (o.type === "parkLamp" ? .48 : 1.6),
            z: o.z,
            y: o.type === "parkLamp" ? o.height-.16 : 4.3,
            power: 4 * night,
            until: 0,
          });
  sources.sort((a, b) => dist(a, p) - dist(b, p));
  if (w.flash > 0)
    sources.unshift({
      x: p.x + Math.sin(p.angle),
      z: p.z + Math.cos(p.angle),
      y: 1.5 + playerHeight(),
      power: 6,
      until: 0,
    });
  torches.forEach((lamp, i) => {
    const f = sources[i];
    lamp.intensity = f?.power ?? 0;
    if(f)lastTorch[i]=t;
    keepLight(lamp,!!f||t>=lastTorch[i]&&t-lastTorch[i]<1.2);
    if (!f) return;
    lamp.position.set(f.x, elevation(f.x, f.z) + f.y, f.z);
    lamp.range = f.y > 3 ? 10 : 6;
    lamp.diffuse.set(1, 0.52, 0.19);
  });
  headlight.intensity = p.car && p.car.hp>0 && (p.car.waterlog??0)<.87 ?
    7*Math.max(night,sky.storm*.38)*(1-Math.min(1,(p.car.panels?.front??0)*1.6)) : 0;
  if(headlight.intensity>0)lastHeadlight=t;
  keepLight(headlight,headlight.intensity>0||t>=lastHeadlight&&t-lastHeadlight<1.2);
  if (p.car) {
    const s = Math.sin(p.car.angle),
      c = Math.cos(p.car.angle);
    headlight.position.set(p.x + 2 * s, elevation(p.x, p.z) + 1, p.z + 2 * c);
    const lookAhead = 8;
    const rise = elevation(p.x + lookAhead * s, p.z + lookAhead * c)
      - elevation(p.x, p.z);
    const pitch = Math.max(-0.45, Math.min(0.24, rise / lookAhead - 0.12));
    headlight.direction.set(s, pitch, c).normalize();
  }
}

// Skip inactive gameplay sources during a cut so they cannot occupy the
// block material's limited light slots ahead of the cinematic key and fill.
export function suspendGameplayLights() {
  const restoreClouds = suspendCloudShadows();
  const sources = [...torches, headlight];
  const enabled = sources.map(source => source.isEnabled());
  for (const source of sources) source.setEnabled(false);
  return () => {
    restoreClouds();
    sources.forEach((source, i) => source.setEnabled(enabled[i]));
  };
}
