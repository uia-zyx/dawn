import { dawnBeforeFog } from "./shaderHooks";
import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase";
import type { Material } from "@babylonjs/core/Materials/material";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import type { UniformBuffer } from "@babylonjs/core/Materials/uniformBuffer";
import type { Scene } from "@babylonjs/core/scene";
import { cloudOpacity, type cloudLighting } from "../config/cloudCover";

type CloudState = ReturnType<typeof cloudLighting>;
const state = { x: 0, z: 0, strength: 0, threshold: 0.22 };
let installed = false;
let suspended = false;

class CloudReceiver extends MaterialPluginBase {
  constructor(
    material: Material,
    private readonly mask: Texture,
  ) {
    super(material, "DawnCloudReceiver", 115, {}, true, true);
    this.doNotSerialize = true;
  }
  getClassName() {
    return "DawnCloudReceiver";
  }
  getSamplers(samplers: string[]) {
    samplers.push("dawnCloudMask");
  }
  getUniforms() {
    return {
      ubo: [{ name: "dawnCloudLight", size: 4, type: "vec4" }],
      fragment: "uniform vec4 dawnCloudLight;",
    };
  }
  bindForSubMesh(buffer: UniformBuffer) {
    buffer.updateFloat4(
      "dawnCloudLight",
      state.x,
      state.z,
      suspended ? 0 : state.strength,
      state.threshold,
    );
    buffer.setTexture("dawnCloudMask", this.mask);
  }
  getCustomCode(shaderType: string) {
    return shaderType === "fragment"
      ? {
          CUSTOM_FRAGMENT_DEFINITIONS: "uniform sampler2D dawnCloudMask;",
          CUSTOM_FRAGMENT_BEFORE_FOG: dawnBeforeFog(`
        if (dawnCloudLight.z > 0.001) {
          vec2 dawnCloudUV = (vPositionW.xz + vPositionW.y * vec2(.37, -.23))
            * vec2(.005208333, .00609756) + dawnCloudLight.xy;
          float cloudBody = smoothstep(dawnCloudLight.w, .88, texture2D(dawnCloudMask, dawnCloudUV).r);
          color.rgb *= vec3(1.0) - cloudBody * dawnCloudLight.z * vec3(1.0, .93, .78);
        }
      `),
        }
      : null;
  }
}

function install(scene: Scene) {
  const receivers = ["earth", "blocks", "plants-cutout", "character-skin"]
    .map((name) => scene.getMaterialByName(name))
    .filter(
      (material): material is Material => !!material &&
        ["StandardMaterial","PBRMaterial"].includes(material.getClassName()),
    );
  if (!receivers.length) return;
  const width = 128;
  const mask = new DynamicTexture(
    "shared-cloud-cover",
    width,
    scene,
    true,
    Texture.TRILINEAR_SAMPLINGMODE,
  );
  mask.wrapU = mask.wrapV = Texture.WRAP_ADDRESSMODE;
  const ctx = mask.getContext();
  const image = ctx.getImageData(0, 0, width, width);
  for (let z = 0; z < width; z++)
    for (let x = 0; x < width; x++) {
      const value = Math.round(
        255 * cloudOpacity((x + 0.5) / width, (z + 0.5) / width),
      );
      const i = (z * width + x) * 4;
      image.data[i] = image.data[i + 1] = image.data[i + 2] = value;
      image.data[i + 3] = 255;
    }
  ctx.putImageData(image, 0, 0);
  mask.update(false);
  for (const material of receivers) new CloudReceiver(material, mask);
  installed = true;
}

export function updateCloudShadows(scene: Scene, cloud: CloudState) {
  Object.assign(state, cloud);
  if (!installed && state.strength > 0) install(scene);
}

export function suspendCloudShadows() {
  suspended = true;
  return () => {
    suspended = false;
  };
}
