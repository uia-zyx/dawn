import { terrainWorkerStats } from "./terrainPrefetch";
import {BoundingInfo} from "@babylonjs/core/Culling/boundingInfo";
import { PixelEntities } from "./pixelEntities";
import {entityPixelProfiles,type EntityPixelStyle} from "../config/entityPixelArt";
import { updateSkyEnvironment } from "./skyIBL";
import { BlockPbr } from "./blockPbr";
import {inferSurface,surfaceSpecs,type SurfaceFamily} from "../config/pbrSurfaces";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import "@babylonjs/core/Shaders/pbr.vertex";
import "@babylonjs/core/Shaders/pbr.fragment";
import { subsurfaceMaterial } from "./subsurfaceMaterials";
import {readMobileDevice} from "../config/mobile";
import { graphicsProfile, parseGraphicsPreset, nextResolution, frameSummary } from "../config/graphicsPresets";
import { cameraHeight, cameraDepth, screenToGroundZ, aimGround } from "../config/cameraView";
import { EnvironmentSurface } from "./environmentSurface";
import { Material } from "@babylonjs/core/Materials/material";
import { playerHeight, world } from "./state";
import { elevation } from "../engine/region";
import { Engine } from "@babylonjs/core/Engines/engine";
import { rendererFor } from "./rendererBackend";
import { Scene } from "@babylonjs/core/scene";
import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import { Camera } from "@babylonjs/core/Cameras/camera";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import "@babylonjs/core/Meshes/thinInstanceMesh";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { bodyGeometry } from "./bodyGeometry";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
// Register the WebGL shaders before the first effect. Vite's SPA fallback
// is HTML, not a valid .fx source when a driver asks for a fresh variant.
import "@babylonjs/core/Shaders/default.vertex";
import "@babylonjs/core/Shaders/default.fragment";
import "@babylonjs/core/Shaders/shadowMap.vertex";
import "@babylonjs/core/Shaders/shadowMap.fragment";
import "@babylonjs/core/Shaders/depthBoxBlur.fragment";
import "@babylonjs/core/Shaders/ShadersInclude/shadowMapFragmentSoftTransparentShadow";
import { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import "@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent";

const canvas = document.querySelector<HTMLCanvasElement>("#game")!;
export const engine = rendererFor(canvas);
export const scene = new Scene(engine);
scene.useRightHandedSystem = true;
updateSkyEnvironment(scene,world.dayTime,0);
scene.fogDensity = 0.006;
scene.fogMode = Scene.FOGMODE_EXP2;
export const camera = new FreeCamera("overhead", new Vector3(0, cameraHeight, cameraDepth), scene);
camera.mode = Camera.ORTHOGRAPHIC_CAMERA;
camera.setTarget(Vector3.Zero());
// Orthographic near plane must cover high neighboring terrain above
// the player's camera, otherwise the mountain is sliced into sky-colored holes.
// Keep the field of view, aiming and camera-to-player distance unchanged.
camera.minZ = -120;
camera.maxZ = 210;
export const ambient = new HemisphericLight("sky", Vector3.Up(), scene);
ambient.diffuse = Color3.FromHexString("#fff2d6");
ambient.groundColor = Color3.FromHexString("#758091");
export const sun = new DirectionalLight("sun", new Vector3(1, -1, 1), scene);
sun.diffuse = Color3.FromHexString("#ffe1ac");
sun.shadowMinZ = 1;
sun.shadowMaxZ = 100;
sun.shadowFrustumSize = 58;
const softwareRenderer=/swiftshader|llvmpipe|software/i.test((engine instanceof Engine?engine.getGlInfo():engine.getInfo()).renderer);
function chosenPreset(){try{return parseGraphicsPreset(localStorage.getItem("ds.quality"));}catch{return "auto" as const;}}
export const graphicsPreset=chosenPreset();
export const graphics=graphicsProfile(graphicsPreset,softwareRenderer,readMobileDevice());
export const lowPower=graphics.lowDetail;
const shadowSize=graphics.shadowSize;
const shadows = new ShadowGenerator(shadowSize, sun);
shadows.usePercentageCloserFiltering = true;
shadows.filteringQuality = lowPower ? ShadowGenerator.QUALITY_LOW : graphics.active==="high"?ShadowGenerator.QUALITY_HIGH:ShadowGenerator.QUALITY_MEDIUM;
// Reduce self-shadow speckling and fade the existing PCF map at its bounds.
shadows.bias = .00135;
shadows.normalBias = .045;
shadows.frustumEdgeFalloff = .20;
shadows.setDarkness(.18);
const shadowSide = new Vector3(), shadowUp = new Vector3();
const vertical = Vector3.Up();
const pending = new Vector3(), pendingDirection = new Vector3();
const shadowMap=shadows.getShadowMap()!;
shadowMap.refreshRate=2;
let sunVegetation=new Set<Mesh>();
/** High preset: real alpha-tested leaf and grass silhouettes in the same
 * directional shadow map as buildings. No extra light or render target. */
export function setVegetationSunCasters(meshes:Mesh[]){
  if(graphics.active!=="high")return;
  const next=new Set(meshes);
  for(const old of sunVegetation)if(!next.has(old))shadows.removeShadowCaster(old);
  for(const mesh of next)if(!sunVegetation.has(mesh))shadows.addShadowCaster(mesh);
  sunVegetation=next;
}

shadowMap.onBeforeBindObservable.add(()=>{
  // The world-space shadow transform must remain aligned with the previous
  // depth map between refreshes; never move it on frames without new depth.
  if(pendingDirection.lengthSquared()>0 && sun.shadowEnabled){
    sun.direction.copyFrom(pendingDirection);
    anchorSun(pending.x,pending.y,pending.z);
  }
});
export function setSunAnchor(x:number,y:number,z:number,dx:number,dy:number,dz:number){
  pending.set(x,y,z);
  pendingDirection.set(dx,dy,dz);
  // A fast driver can move several metres between low-FPS render frames.
  // Never reuse the previous vehicle's shadow during driving: a stale
  // shadow map looks like a second dark car sitting behind the vehicle.
  // Stationary/slow gameplay retains its existing two-frame shadow budget.
  const cadence=world.player.car&&Math.abs(world.player.car.speed)>2?1:2;
  if(shadowMap.refreshRate!==cadence)shadowMap.refreshRate=cadence;
  if(!scene.shadowsEnabled || !sun.shadowEnabled) {
    sun.direction.copyFrom(pendingDirection);
    anchorSun(x,y,z);
  }
}
function anchorSun(x:number,y:number,z:number){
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
const material = new PBRMaterial("blocks", scene);
material.albedoColor=Color3.White();
material.metallic=0;
material.roughness=.82;
material.directIntensity=1;
material.environmentIntensity=.85;
material.specularIntensity=.82;
// Retain the game's light source ranges for point lamps and cinematic stage.
material.usePhysicalLightFalloff=false;
new EnvironmentSurface(material,"blocks",lowPower);
new BlockPbr(material);
new PixelEntities(material);
material.transparencyMode = Material.MATERIAL_OPAQUE;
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
let resolution:number=graphics.start;
let frames:number[]=[],windowTime=0;
let measured=frameSummary([]);
export function graphicsDiagnostics(){
  return {...measured,scale:resolution,width:engine.getRenderWidth(),height:engine.getRenderHeight(),
    preset:graphics.active,software:softwareRenderer,terrainWorker:terrainWorkerStats()};
}
export function adapt(seconds:number) {
  if(!Number.isFinite(seconds)||seconds<=0)return;
  // Include slow frames in the diagnostic; do not lower resolution solely
  // because of a suspended tab (that context resets the sample window).
  if(document.hidden){frames=[];windowTime=0;return;}
  const sample=Math.min(seconds,2);
  frames.push(sample);windowTime+=sample;
  if(frames.length<40&&(frames.length<6||windowTime<1.15))return;
  measured=frameSummary(frames);
  const old=resolution;
  resolution=nextResolution(resolution,measured.meanMs/1000,graphics);
  if(resolution!==old)resize();
  frames=[];windowTime=0;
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
  const nx=(2*x)/innerWidth-1,ny=(2*y)/innerHeight-1;
  const hit={x:camera.position.x+nx*camera.orthoRight!,z:camera.position.z-cameraDepth+ny*camera.orthoTop!*screenToGroundZ};
  // Iterate against the real streamed terrain just as the old camera did;
  // the screen-to-ground geometry corresponds to the new pitch.
  for(let n=0;n<3;n++)hit.z=aimGround(camera.position.z,camera.position.y,ny,camera.orthoTop!,
    playerHeight(),elevation(hit.x,hit.z));
  return hit;
}
export class VoxelBatch {
  readonly mesh: Mesh;
  offset = 0;
  count = 0;
  matrices: Float32Array;
  colors: Float32Array;
  readonly pbrParams:Float32Array;
  readonly pixelParts:Float32Array;
  private readonly restored = engine.onContextRestoredObservable.add(()=>{
    // ThinInstance matrix buffers upload only used vertices; rebuild their
    // full backing storage after losing the device, including cached chunks.
    this.mesh.thinInstanceSetBuffer("matrix",this.matrices,16,false);
    this.mesh.thinInstanceSetBuffer("color",this.colors,4,false);
    this.mesh.thinInstanceSetBuffer("dawnPbr",this.pbrParams,4,false);
    this.mesh.thinInstanceSetBuffer("dawnPixelPart",this.pixelParts,4,false);
    this.mesh.thinInstanceCount=this.count;
    this.mesh.thinInstanceBufferUpdated("matrix");
  });
  private changedColor=false;
  private changedPbr=false;
  private changedPixels=false;
  private minX=Infinity;private minY=Infinity;private minZ=Infinity;
  private maxX=-Infinity;private maxY=-Infinity;private maxZ=-Infinity;
  constructor(readonly capacity: number, mesh?:Mesh,private readonly staticBounds=false) {
    this.mesh = mesh ?? CreateBox("batch", { size: 1 }, scene);
    this.mesh.material = material;
    this.mesh.alwaysSelectAsActiveMesh = !staticBounds;
    this.mesh.doNotSyncBoundingInfo = true;
    this.mesh.receiveShadows = true;
    shadows.addShadowCaster(this.mesh);
    this.matrices = new Float32Array(16 * capacity);
    this.colors = new Float32Array(4 * capacity);
    this.pbrParams=new Float32Array(4*capacity);
    this.pixelParts=new Float32Array(4*capacity);
    this.mesh.thinInstanceSetBuffer("matrix", this.matrices, 16, false);
    this.mesh.thinInstanceSetBuffer("color", this.colors, 4, false);
    this.mesh.thinInstanceSetBuffer("dawnPbr",this.pbrParams,4,false);
    this.mesh.thinInstanceSetBuffer("dawnPixelPart",this.pixelParts,4,false);
  }
  begin() {
    this.count=0;this.changedColor=this.changedPbr=this.changedPixels=false;
    if(this.staticBounds){
      this.minX=this.minY=this.minZ=Infinity;
      this.maxX=this.maxY=this.maxZ=-Infinity;
    }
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
    pitch = 0,
    roll = 0,
    surface?:SurfaceFamily,
    pixel:EntityPixelStyle="none",
  ) {
    if (this.count >= this.capacity) return;
    const c = Math.cos(angle),
      s = Math.sin(angle);
    const i = this.count * 16,
      j = this.count++ * 4,
      m = this.matrices;
    if(pitch||roll){
      const cp=Math.cos(pitch),sp=Math.sin(pitch),cr=Math.cos(roll),sr=Math.sin(roll);
      m[i]=c*cr*w; m[i+1]=sr*w; m[i+2]=-s*cr*w;
      m[i+4]=(-c*sr*cp+s*sp)*h; m[i+5]=cr*cp*h; m[i+6]=(s*sr*cp+c*sp)*h;
      m[i+8]=(c*sr*sp+s*cp)*d; m[i+9]=-cr*sp*d; m[i+10]=(-s*sr*sp+c*cp)*d;
    }else{
      m[i]=c*w; m[i+1]=0; m[i+2]=-s*w;
      m[i+4]=0; m[i+5]=h; m[i+6]=0;
      m[i+8]=s*d; m[i+9]=0; m[i+10]=c*d;
    }
    m[i + 12] = x;
    m[i + 13] = y + this.offset;
    m[i + 14] = z;
    m[i + 15] = 1;
    if(this.staticBounds){
      const rx=(Math.abs(m[i])+Math.abs(m[i+4])+Math.abs(m[i+8]))*.5,
        ry=(Math.abs(m[i+1])+Math.abs(m[i+5])+Math.abs(m[i+9]))*.5,
        rz=(Math.abs(m[i+2])+Math.abs(m[i+6])+Math.abs(m[i+10]))*.5;
      this.minX=Math.min(this.minX,m[i+12]-rx);this.maxX=Math.max(this.maxX,m[i+12]+rx);
      this.minY=Math.min(this.minY,m[i+13]-ry);this.maxY=Math.max(this.maxY,m[i+13]+ry);
      this.minZ=Math.min(this.minZ,m[i+14]-rz);this.maxZ=Math.max(this.maxZ,m[i+14]+rz);
    }
    const r=Math.fround(((color>>16)&255)/255),g=Math.fround(((color>>8)&255)/255),b=Math.fround((color&255)/255);
    if(this.colors[j]!==r||this.colors[j+1]!==g||this.colors[j+2]!==b||this.colors[j+3]!==1){
      this.changedColor=true;this.colors[j]=r;this.colors[j+1]=g;this.colors[j+2]=b;this.colors[j+3]=1;
    }
    const spec=surfaceSpecs[surface??inferSurface(color,w,h,d)];
    if(this.pbrParams[j]!==Math.fround(spec[0])||this.pbrParams[j+1]!==Math.fround(spec[1])||
      this.pbrParams[j+2]!==Math.fround(spec[2])||this.pbrParams[j+3]!==Math.fround(spec[3])){
      this.changedPbr=true;this.pbrParams.set(spec,j);
    }
    const fw=Math.fround(w),fh=Math.fround(h),fd=Math.fround(d),kind=entityPixelProfiles[pixel].kind;
    if(this.pixelParts[j]!==fw||this.pixelParts[j+1]!==fh||this.pixelParts[j+2]!==fd||this.pixelParts[j+3]!==kind){
      this.changedPixels=true;this.pixelParts[j]=fw;this.pixelParts[j+1]=fh;this.pixelParts[j+2]=fd;this.pixelParts[j+3]=kind;
    }
  }
  end() {
    this.mesh.setEnabled(this.count > 0);
    this.mesh.thinInstanceCount = this.count;
    if(!this.count)return;
    if(this.staticBounds)this.mesh.setBoundingInfo(new BoundingInfo(
      new Vector3(this.minX-.05,this.minY-.05,this.minZ-.05),new Vector3(this.maxX+.05,this.maxY+.05,this.maxZ+.05)));
    this.mesh.thinInstanceBufferUpdated("matrix");
    // Stable material attributes need not be transferred for every walking
    // animation or camera frame. Matrix data still updates each frame.
    if(this.changedColor)this.mesh.thinInstancePartialBufferUpdate("color",this.count,0);
    if(this.changedPbr)this.mesh.thinInstancePartialBufferUpdate("dawnPbr",this.count,0);
    if(this.changedPixels)this.mesh.thinInstancePartialBufferUpdate("dawnPixelPart",this.count,0);
  }
  dispose() {
    engine.onContextRestoredObservable.remove(this.restored);
    shadows.removeShadowCaster(this.mesh);
    this.mesh.dispose();
  }
}
// Render all rounded character volumes with the same mesh/material and a
// single extra thin-instance group. Distant character parts may use boxes.
const shapeMesh = new Mesh("character-volumes",scene);
const shapeData = new VertexData();
Object.assign(shapeData,bodyGeometry());
shapeData.applyToMesh(shapeMesh);
export const bodyVolumes=new VoxelBatch(2400,shapeMesh);
// Short, frequently overlapping scaled limbs and hair should not sample
// their own cascade shadow. They still cast to the floor and scenery.
bodyVolumes.mesh.receiveShadows=false;
bodyVolumes.mesh.setEnabled(false);
const skinMesh=new Mesh("subsurface-skin-volumes",scene);
shapeData.applyToMesh(skinMesh);
export const skinVolumes=new VoxelBatch(400,skinMesh);
const skinMaterial=subsurfaceMaterial(scene,"skin",lowPower,graphicsPreset==="high");
new PixelEntities(skinMaterial);
skinVolumes.mesh.material=skinMaterial;
skinVolumes.mesh.receiveShadows=false;
skinVolumes.mesh.setEnabled(false);

export const dynamic = new class extends VoxelBatch {
  override begin(){super.begin();bodyVolumes.begin();skinVolumes.begin();}
  override end(){super.end();bodyVolumes.end();skinVolumes.end();}
}(6000);
export const structures = new VoxelBatch(6000,undefined,true);
structures.mesh.setEnabled(false);
