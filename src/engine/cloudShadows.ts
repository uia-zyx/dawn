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
      suspended ? 0 : Math.min(.62,state.strength*1.7),
      state.threshold,
    );
    buffer.setTexture("dawnCloudMask", this.mask);
  }
  getCustomCode(shaderType: string):Record<string,string>|null {
    if(shaderType!=="fragment")return null;
    const source=`
        vec3 dawnCloudTransmission=vec3(1.);
        vec2 dawnCloudUV = (vPositionW.xz + vPositionW.y * vec2(.37, -.23))
            * vec2(.005208333, .00609756) + dawnCloudLight.xy;
        vec2 dawnCloudDX=dFdx(dawnCloudUV),dawnCloudDY=dFdy(dawnCloudUV);
        if (dawnCloudLight.z > 0.001) {
          float cloudBody = smoothstep(dawnCloudLight.w, .88, textureGrad(dawnCloudMask,dawnCloudUV,dawnCloudDX,dawnCloudDY).r);
          dawnCloudTransmission=vec3(1.0)-cloudBody*dawnCloudLight.z*vec3(1.,.96,.89);
        }
    `;
    const hooks:Record<string,string>={
      CUSTOM_FRAGMENT_DEFINITIONS:"uniform sampler2D dawnCloudMask;",
      CUSTOM_FRAGMENT_BEFORE_LIGHTS:source,
    };
    // Modulate the actual directional light's diffuse and GGX specular terms.
    // Sky IBL, fire, headlights and indoor lamps stay illuminated under clouds.
    for(let i=0;i<6;i++)hooks["CUSTOM_LIGHT"+i+"_COLOR"]=`
       #ifdef DIRLIGHT${i}
       diffuse${i}.rgb*=dawnCloudTransmission; // DAWN_DIRECTIONAL_CLOUD
       #endif
    `;
    return hooks;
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

/** Install even at night so a subsequent dawn never changes material defines. */
export function prepareCloudShadows(scene:Scene){if(!installed)install(scene);}
export function updateCloudShadows(scene: Scene, cloud: CloudState) {
  Object.assign(state, cloud);
  prepareCloudShadows(scene);
}

export function suspendCloudShadows() {
  suspended = true;
  return () => {
    suspended = false;
  };
}
