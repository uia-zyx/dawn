import { Light } from "@babylonjs/core/Lights/light";
import { ImageProcessingConfiguration } from "@babylonjs/core/Materials/imageProcessingConfiguration";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { PointLight } from "@babylonjs/core/Lights/pointLight";
import { SpotLight } from "@babylonjs/core/Lights/spotLight";
import { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Shot } from "../config/film";
import { ambient, bodyVolumes, dynamic, lowPower, scene, sun } from "./render";

type Triple = [number, number, number];
type Lighting = {
  fog: Triple;
  density: number;
  key: Triple;
  source: Triple;
  target: Triple;
  bounce: Triple;
  bounceAt: Triple;
  fill: number;
  sun: number;
  exposure: number;
};
const interiors: Record<"ward" | "lab" | "receiver", Lighting> = {
  ward: {
    fog: [0.077, 0.106, 0.102],
    density: 0.014,
    key: [1, 0.79, 0.51],
    // The light hangs below the canvas ceiling/rafters, not above the tent roof.
    source: [0.55, 3.12, 0.35],
    target: [0, 0.92, -0.75],
    bounce: [0.56, 0.72, 0.92],
    bounceAt: [-2, 1.9, 1.7],
    fill: 0.58,
    sun: 0.1,
    exposure: 1.26,
  },
  lab: {
    fog: [0.057, 0.106, 0.14],
    density: 0.025,
    key: [0.94, 0.76, 0.53],
    source: [-0.7, 3.63, -0.35],
    target: [0, 1.2, 0.36],
    bounce: [0.29, 0.83, 0.69],
    bounceAt: [0.63, 1.61, 1.27],
    fill: 0.62,
    sun: 0.12,
    exposure: 1.16,
  },
  receiver: {
    fog: [0.078, 0.101, 0.12],
    density: 0.018,
    key: [1, 0.67, 0.4],
    source: [-1.6, 2.7, 0.32],
    target: [0, 1.1, 0],
    bounce: [0.37, 0.68, 1],
    bounceAt: [1.2, 1.6, 1.4],
    fill: 0.56,
    sun: 0.12,
    exposure: 1.21,
  },
};
const cityEvening: Lighting = {
  fog: [0.27, 0.32, 0.4],
  density: 0.017,
  key: [1, 0.85, 0.66],
  source: [1.1, 5.7, 3.2],
  target: [0, 0.5, 1.4],
  bounce: [0.49, 0.74, 0.91],
  bounceAt: [-5, 3.4, 2],
  fill: 0.79,
  sun: 0.69,
  exposure: 1.19,
};
const twilight: Lighting = {
  fog: [0.17, 0.23, 0.37],
  density: 0.03,
  key: [1, 0.7, 0.4],
  source: [-7, 7, 5],
  target: [0, 1, 0],
  bounce: [0.37, 0.6, 1],
  bounceAt: [4, 3, -4],
  fill: 0.77,
  sun: 0.54,
  exposure: 1.15,
};
const sunrise: Lighting = {
  fog: [0.57, 0.31, 0.23],
  density: 0.024,
  key: [1, 0.67, 0.38],
  source: [-8, 5, -4],
  target: [0, 1, 0],
  bounce: [0.45, 0.62, 1],
  bounceAt: [5, 3, 7],
  fill: 0.79,
  sun: 0.92,
  exposure: 1.12,
};

export const filmAltitude = 600;
const processing = scene.imageProcessingConfiguration;
let spot: SpotLight | undefined,
  bounce: PointLight | undefined,
  rim: PointLight | undefined,
  shadow: ShadowGenerator;
let registeredSkin: AbstractMesh | undefined;

function stagePBR() {
  const name = dynamic.mesh.material?.getClassName();
  return name === "PBRMaterial" || name === "PBRMetallicRoughnessMaterial";
}

function syncStageMeshes(skin?: AbstractMesh) {
  if (!spot || !bounce || !rim) return;
  const meshes = [dynamic.mesh, bodyVolumes.mesh, ...(skin ? [skin] : [])];
  for (const light of [spot, bounce, rim])
    light.includedOnlyMeshes = meshes.slice();
  if (registeredSkin && registeredSkin !== skin)
    shadow.removeShadowCaster(registeredSkin);
  if (skin && registeredSkin !== skin) shadow.addShadowCaster(skin, false);
  registeredSkin = skin;
}

function stageLights() {
  if (spot && bounce && rim) return [spot, bounce, rim] as const;
  spot = new SpotLight(
    "film-practical",
    Vector3.Zero(),
    Vector3.Down(),
    1.93,
    2,
    scene,
  );
  // The scene's gameplay material uses legacy spot ranges. Override the
  // cinematic practical only so its large pool feathers at the edges.
  if (stagePBR()) {
    spot.falloffType = Light.FALLOFF_GLTF;
    spot.innerAngle = 0.84;
  }
  bounce = new PointLight("film-bounce", Vector3.Zero(), scene);
  rim = new PointLight("film-rim", Vector3.Zero(), scene);
  bounce.specular.set(0, 0, 0);
  rim.specular.set(0.15, 0.16, 0.19);
  spot.shadowMinZ = 0.25;
  spot.shadowMaxZ = 32;
  // A fixed stage map covers only these cinematics meshes. The regular
  // sun map is suspended, so there is still only one shadow-rendering light.
  shadow = new ShadowGenerator(lowPower ? 512 : 1024, spot);
  shadow.bias = 0.00105;
  shadow.normalBias = 0.026;
  shadow.usePercentageCloserFiltering = true;
  shadow.filteringQuality = lowPower
    ? ShadowGenerator.QUALITY_LOW
    : ShadowGenerator.QUALITY_MEDIUM;
  shadow.frustumEdgeFalloff = 0.16;
  shadow.setDarkness(0.27);
  shadow.addShadowCaster(dynamic.mesh, false);
  shadow.addShadowCaster(bodyVolumes.mesh, false);
  syncStageMeshes();
  return [spot, bounce, rim] as const;
}

export function enterFilmLight(useShadows: boolean) {
  // The skin batch is optional on older builds. Thin-instance transforms are
  // local to their source mesh, so shifting its root lifts all film instances
  // without changing the gameplay renderer or its normal instance buffers.
  const skin = scene.getMeshByName("subsurface-skin-volumes") ?? undefined;
  const saved = {
    fogColor: scene.fogColor.clone(),
    clearColor: scene.clearColor.clone(),
    density: scene.fogDensity,
    shadowEnabled: scene.shadowsEnabled,
    sunShadow: sun.shadowEnabled,
    sunColor: sun.diffuse.clone(),
    sunDir: sun.direction.clone(),
    sunStrength: sun.intensity,
    ambColor: ambient.diffuse.clone(),
    ground: ambient.groundColor.clone(),
    ambStrength: ambient.intensity,
    exposure: processing.exposure,
    contrast: processing.contrast,
    gameplayGrade: processing.colorCurvesEnabled,
    environmentIntensity: scene.environmentIntensity,
    toneMapping: processing.toneMappingEnabled,
    toneMappingType: processing.toneMappingType,
    actorOffset: bodyVolumes.offset,
    skinHeight: skin?.position.y,
  };
  const [key, fill, back] = stageLights();
  if (skin !== registeredSkin) syncStageMeshes(skin);
  bodyVolumes.offset = filmAltitude;
  if (skin) skin.position.y += filmAltitude;
  key.setEnabled(true);
  fill.setEnabled(true);
  back.setEnabled(true);
  key.shadowEnabled = useShadows;
  sun.shadowEnabled = false;
  processing.colorCurvesEnabled = false;
  if (stagePBR()) {
    processing.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
    processing.toneMappingEnabled = true;
  }
  scene.shadowsEnabled = useShadows;
  return () => {
    key.setEnabled(false);
    fill.setEnabled(false);
    back.setEnabled(false);
    bodyVolumes.offset = saved.actorOffset;
    if (skin && saved.skinHeight !== undefined)
      skin.position.y = saved.skinHeight;
    scene.environmentIntensity = saved.environmentIntensity;
    processing.toneMappingType = saved.toneMappingType;
    processing.toneMappingEnabled = saved.toneMapping;
    scene.fogColor.copyFrom(saved.fogColor);
    scene.clearColor.copyFrom(saved.clearColor);
    scene.fogDensity = saved.density;
    scene.shadowsEnabled = saved.shadowEnabled;
    sun.shadowEnabled = saved.sunShadow;
    sun.diffuse.copyFrom(saved.sunColor);
    sun.direction.copyFrom(saved.sunDir);
    sun.intensity = saved.sunStrength;
    ambient.diffuse.copyFrom(saved.ambColor);
    ambient.groundColor.copyFrom(saved.ground);
    ambient.intensity = saved.ambStrength;
    processing.exposure = saved.exposure;
    processing.contrast = saved.contrast;
    processing.colorCurvesEnabled = saved.gameplayGrade;
  };
}

export function filmLight(set: Shot[0], t: number, reduced: boolean) {
  const p =
    set === "crash"
      ? cityEvening
      : set === "ward" || set === "lab" || set === "receiver"
        ? interiors[set]
        : set === "dawn" || set === "bus"
          ? sunrise
          : twilight;
  const [key, fill, back] = stageLights();
  const pbr = stagePBR();
  const interior = set === "ward" || set === "lab" || set === "receiver";
  const [sx, sy, sz] = p.source;
  key.position.set(sx, filmAltitude + sy, sz);
  key.direction
    .set(p.target[0] - sx, p.target[1] - sy, p.target[2] - sz)
    .normalize();
  key.diffuse.set(...p.key);
  key.specular.set(p.key[0] * 0.7, p.key[1] * 0.7, p.key[2] * 0.7);
  key.range = interior ? 12 : 22;
  key.intensity = pbr ? (interior ? 20 : 32) : set === "ward" ? 7.8 : 10.4;
  if (set === "ward" && !reduced)
    key.intensity *= 1 - 0.05 * Math.max(0, Math.sin(t * 4)) ** 6;
  fill.position.set(p.bounceAt[0], filmAltitude + p.bounceAt[1], p.bounceAt[2]);
  fill.diffuse.set(...p.bounce);
  fill.range = interior ? 6.5 : 12;
  fill.intensity = pbr
    ? set === "lab"
      ? 7.4
      : 5.2
    : set === "lab"
      ? 4.1
      : 2.8;
  back.position.set(
    interior ? -1.65 : -4.5,
    filmAltitude + (interior ? 2.23 : 5.4),
    interior ? -1.9 : -5.2,
  );
  back.diffuse.set(0.62, 0.77, 1);
  back.range = interior ? 4.6 : 9.5;
  back.intensity = pbr ? 3.3 : 1.65;
  scene.environmentIntensity = interior ? 0.24 : 0.35;
  scene.fogColor.set(...p.fog);
  scene.fogDensity = p.density;
  scene.clearColor.set(...p.fog, 1);
  sun.direction
    .set(set === "dawn" || set === "bus" ? 0.75 : -0.52, -0.43, 0.49)
    .normalize();
  sun.diffuse.set(...p.key);
  sun.intensity = p.sun;
  ambient.diffuse.set(0.75, 0.82, 1);
  ambient.groundColor.set(0.36, 0.34, 0.33);
  ambient.intensity = p.fill * (pbr ? 0.77 : 0.83);
  processing.exposure = p.exposure + (pbr ? 0.12 : 0.035);
  processing.contrast = pbr ? 1.06 : 1.11;
}
