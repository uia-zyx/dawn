import { playerHeight } from "./state";
import { elevation } from "../engine/region";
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

const canvas = document.querySelector<HTMLCanvasElement>("#game")!;
export const engine = new Engine(canvas, true, { stencil: true });
export const scene = new Scene(engine);
scene.useRightHandedSystem = true;
scene.fogDensity = 0.006;
scene.fogMode = Scene.FOGMODE_EXP2;
export const camera = new FreeCamera("overhead", new Vector3(0, 34, 26), scene);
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
export const lowPower = /swiftshader|llvmpipe|software/i.test(
  engine.getGlInfo().renderer,
);
const shadowSize = lowPower ? 768 : 1536;
const shadows = new ShadowGenerator(shadowSize, sun);
shadows.usePercentageCloserFiltering = true;
shadows.filteringQuality = lowPower ? ShadowGenerator.QUALITY_LOW : ShadowGenerator.QUALITY_MEDIUM;
shadows.bias = .00032;
shadows.normalBias = .018;
shadows.setDarkness(.13);
const shadowSide = new Vector3(), shadowUp = new Vector3();
const vertical = Vector3.Up();
export function setSunAnchor(x:number,y:number,z:number){
  // Snap the moving orthographic shadow camera in its own plane, not world X/Z.
  // This prevents roof and lamp edges from crawling as the player walks.
  Vector3.CrossToRef(vertical,sun.direction,shadowSide);
  shadowSide.normalize();
  Vector3.CrossToRef(sun.direction,shadowSide,shadowUp);
  const texel = sun.shadowFrustumSize / shadowSize;
  const anchor = sun.position.set(x,y,z);
  for(const axis of [shadowSide,shadowUp]){
    const coord = Vector3.Dot(anchor,axis);
    const delta = Math.round(coord/texel)*texel-coord;
    anchor.x += axis.x*delta;
    anchor.y += axis.y*delta;
    anchor.z += axis.z*delta;
  }
  anchor.x -= sun.direction.x*37;
  anchor.y -= sun.direction.y*37;
  anchor.z -= sun.direction.z*37;
}
const material = new StandardMaterial("blocks", scene);
material.specularColor = Color3.Black();
material.maxSimultaneousLights = 6;
let zoom = 1,
  magnification = 1;
addEventListener("wheel", (e) => {
  if ((e.target as HTMLElement)?.id === "game")
    magnification = Math.min(
      2.2,
      Math.max(0.92, magnification * Math.exp(-e.deltaY * 0.001)),
    );
});
export function projection(target: number, smooth: number) {
  zoom += (target - zoom) * smooth;
  const aspect = Math.max(1,innerWidth) / Math.max(1,innerHeight);
  const top = Math.min(24, 43 / aspect) / 2 / zoom / magnification;
  camera.orthoTop = top;
  camera.orthoBottom = -top;
  camera.orthoLeft = -top * aspect;
  camera.orthoRight = top * aspect;
}
let resolution = lowPower ? 0.55 : 1,
  frames = 0,
  total = 0;
export function adapt(seconds: number) {
  if (seconds > 0.5) return;
  frames++;
  total += seconds;
  if (frames < 50) return;
  const before = resolution;
  resolution = Math.min(
    1,
    Math.max(0.5, resolution + (total > 2 ? -0.12 : total < 0.86 ? 0.07 : 0)),
  );
  if (before !== resolution) resize();
  frames = total = 0;
}
function resize() {
  engine.setSize(
    Math.max(2,Math.floor(innerWidth * resolution)),
    Math.max(2,Math.floor(innerHeight * resolution)),
  );
  projection(zoom, 1);
}
resize();
addEventListener("resize", resize);
export function aim(x: number, y: number) {
  const hit = {
    x: camera.position.x + ((2 * x) / innerWidth - 1) * camera.orthoRight!,
    z:
      camera.position.z -
      26 +
      ((2 * y) / innerHeight - 1) *
        camera.orthoTop! *
        (Math.hypot(34, 26) / 34),
  };
  const base = hit.z - ((camera.position.y - 35 - playerHeight()) * 26) / 34;
  for (let n = 0; n < 3; n++)
    hit.z = base + (elevation(hit.x, hit.z) * 26) / 34;
  return hit;
}
export class VoxelBatch {
  mesh = CreateBox("batch", { size: 1 }, scene);
  offset = 0;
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
    m[i + 13] = y + this.offset;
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
