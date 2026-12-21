import { waterDepth } from "./river";
import { playerHeight } from "./stairs";
import { sky } from "../systems/weather";
import { PointLight } from "@babylonjs/core/Lights/pointLight";
import { SpotLight } from "@babylonjs/core/Lights/spotLight";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { scene, sun, ambient } from "./render";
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

export function lighting() {
  const p = w.player,
    t = w.elapsed;
  const dusk =
    Math.exp(-(((w.dayTime - 17.35) / 1.9) ** 2)) +
    Math.exp(-(((w.dayTime - 6.7) / 1.8) ** 2));
  const night = Math.max(0, Math.min(1, (Math.abs(w.dayTime - 12) - 5) / 2));
  const warm = (1 - sky.storm) * dusk;
  ambient.diffuse.set(
    0.89 - 0.29 * Number(night),
    0.91 - 0.17 * Number(night),
    1,
  );
  ambient.groundColor.set(0.27, 0.34, 0.44);
  sun.diffuse.set(
    1 - night * 0.51,
    0.93 - night * 0.29 - warm * 0.4 * (1 - night),
    0.8 + night * 0.2 - warm * 0.51 * (1 - night),
  );
  sun.position.y = elevation(p.x, p.z) + 26 - warm * 16;
  sun.direction
    .set(p.x - sun.position.x, elevation(p.x, p.z) - sun.position.y, 18)
    .normalize();
  sun.intensity = night * 0.34 + (1 - night) * (sun.intensity + warm * 0.43);
  scene.imageProcessingConfiguration.contrast = 1.16 + warm*.07;
  scene.imageProcessingConfiguration.exposure = 1.04 + night*.09;
  const sources = w.fires
    .filter((f) => dist(f, p) < 18)
    .map((f) => ({ ...f, y: 1.2, power: 4 + 0.45 * Math.sin(t * 19) }));
  for(const car of w.cars)
    if((car.fire??0)>0 && dist(car,p)<16 && waterDepth(car)<=.10)
      sources.push({x:car.x+Math.sin(car.angle)*1.13,z:car.z+Math.cos(car.angle)*1.13,
        y:1.04,power:4.7+.9*Math.sin(t*23+car.x),until:0});

  if (night)
    for (const chunk of chunks.values())
      for (const o of chunk.objects)
        if ((o.type === "lamp" || o.type === "lighthouse") && dist(o, p) < 19)
          sources.push({
            x: o.x - 1.6,
            z: o.z,
            y: 4.3,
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
    if (!f) return;
    lamp.position.set(f.x, elevation(f.x, f.z) + f.y, f.z);
    lamp.range = f.y > 3 ? 10 : 6;
    lamp.diffuse.set(1, 0.52, 0.19);
  });
  headlight.intensity = p.car && p.car.hp>0 && (p.car.waterlog??0)<.87 ?
    7*Math.max(night,sky.storm*.38)*(1-Math.min(1,(p.car.panels?.front??0)*1.6)) : 0;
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
  const sources = [...torches, headlight];
  const enabled = sources.map(source => source.isEnabled());
  for (const source of sources) source.setEnabled(false);
  return () => sources.forEach((source, i) => source.setEnabled(enabled[i]));
}
