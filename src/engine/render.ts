import { Engine } from "@babylonjs/core/Engines/engine";
import { Scene } from "@babylonjs/core/scene";
import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import { Camera } from "@babylonjs/core/Cameras/camera";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import "@babylonjs/core/Meshes/thinInstanceMesh";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import "@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent";

export const engine = new Engine(
  document.querySelector<HTMLCanvasElement>("#game")!,
  false,
  { stencil: true },
);
export const scene = new Scene(engine);
scene.useRightHandedSystem = true;
scene.fogMode = Scene.FOGMODE_EXP2;
export const camera = new FreeCamera("overhead", new Vector3(0, 26, 26), scene);
camera.mode = Camera.ORTHOGRAPHIC_CAMERA;
camera.setTarget(Vector3.Zero());
camera.minZ = 0.1;
camera.maxZ = 160;
export const ambient = new HemisphericLight("sky", Vector3.Up(), scene);
ambient.diffuse = Color3.FromHexString("#fff2d6");
ambient.groundColor = Color3.FromHexString("#758091");
export const sun = new DirectionalLight("sun", new Vector3(1, -1, 1), scene);
sun.diffuse = Color3.FromHexString("#ffe1ac");
sun.shadowMinZ = 1;
sun.shadowMaxZ = 100;
sun.shadowFrustumSize = 58;
const shadows = new ShadowGenerator(1024, sun);
shadows.usePercentageCloserFiltering = true;
shadows.filteringQuality = ShadowGenerator.QUALITY_LOW;
shadows.bias = 0.0006;
shadows.normalBias = 0.027;
const material = new StandardMaterial("blocks", scene);
material.specularColor = Color3.Black();
let zoom = 1;
export function projection(target: number, smooth: number) {
  zoom += (target - zoom) * smooth;
  const aspect = innerWidth / innerHeight;
  const top = Math.min(24, 44 / aspect) / 2 / zoom;
  camera.orthoTop = top;
  camera.orthoBottom = -top;
  camera.orthoLeft = -top * aspect;
  camera.orthoRight = top * aspect;
}
function resize() {
  engine.setSize(Math.floor(innerWidth * 0.8), Math.floor(innerHeight * 0.8));
  projection(zoom, 1);
}
resize();
addEventListener("resize", resize);
export function aim(x: number, y: number) {
  return {
    x: camera.position.x + ((2 * x) / innerWidth - 1) * camera.orthoRight!,
    z:
      camera.position.z -
      25 +
      ((2 * y) / innerHeight - 1) * camera.orthoTop! * Math.SQRT2,
  };
}
export class VoxelBatch {
  mesh = CreateBox("batch", { size: 1 }, scene);
  count = 0;
  matrices: Float32Array;
  colors: Float32Array;
  constructor(readonly capacity: number) {
    this.mesh.material = material;
    this.mesh.alwaysSelectAsActiveMesh = true;
    this.mesh.doNotSyncBoundingInfo = true;
    this.mesh.receiveShadows = true;
    shadows.addShadowCaster(this.mesh);
    this.matrices = new Float32Array(16 * capacity);
    this.colors = new Float32Array(4 * capacity);
    this.mesh.thinInstanceSetBuffer("matrix", this.matrices, 16, false);
    this.mesh.thinInstanceSetBuffer("color", this.colors, 4, false);
  }
  begin() {
    this.count = 0;
  }
  box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    angle = 0,
  ) {
    if (this.count >= this.capacity) return;
    const c = Math.cos(angle),
      s = Math.sin(angle);
    const i = this.count * 16,
      j = this.count++ * 4,
      m = this.matrices;
    m[i] = c * w;
    m[i + 2] = -s * w;
    m[i + 5] = h;
    m[i + 8] = s * d;
    m[i + 10] = c * d;
    m[i + 12] = x;
    m[i + 13] = y;
    m[i + 14] = z;
    m[i + 15] = 1;
    this.colors[j] = ((color >> 16) & 255) / 255;
    this.colors[j + 1] = ((color >> 8) & 255) / 255;
    this.colors[j + 2] = (color & 255) / 255;
    this.colors[j + 3] = 1;
  }
  end() {
    this.mesh.setEnabled(this.count > 0);
    this.mesh.thinInstanceCount = this.count;
    this.mesh.thinInstanceBufferUpdated("matrix");
    this.mesh.thinInstanceBufferUpdated("color");
  }
  dispose() {
    shadows.removeShadowCaster(this.mesh);
    this.mesh.dispose();
  }
}
export const dynamic = new VoxelBatch(6000);
