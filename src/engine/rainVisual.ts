import {ShaderLanguage} from "@babylonjs/core/Materials/shaderLanguage";
import {rainVertexWGSL,rainFragmentWGSL} from "./weatherWGSL";
import { Vector3, Vector4 } from "@babylonjs/core/Maths/math.vector";
import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { engine, lowPower, scene } from "./render";
import { world } from "./state";
import { atBuilding, elevation } from "./region";
import { sky } from "./skyState";
import { rainVisualProfile } from "../config/rainSurface";

const vertexSource = `precision highp float;
attribute vec3 position;
attribute vec2 uv;
attribute vec4 color;
uniform mat4 viewProjection;
uniform vec4 nearPlayer, shower, shelter;
uniform vec3 pixel;
varying vec3 ribbon;
void main(){
  float t=shower.x, wind=shower.y;
  vec2 xz=nearPlayer.xz+mod(position.xz + vec2(pixel.z, t * 1.35) - nearPlayer.xz + 26.,52.)-26.;
  float y=nearPlayer.y + fract(color.y - t*(.82+.41*color.x))*21.-2.;
  vec3 center=vec3(xz.x,y,xz.y);
  vec3 trail=vec3(-wind*.072,.85+color.x*1.12,-.12);
  vec4 a=viewProjection*vec4(center,1.);
  vec4 b=viewProjection*vec4(center+trail,1.);
  vec2 direction=(b.xy/b.w-a.xy/a.w)/pixel.xy;
  vec2 across=vec2(direction.y,-direction.x)/max(.001,length(direction));
  vec4 clip=mix(a,b,uv.y);
  clip.xy += across*pixel.xy*uv.x*clip.w*(.76+color.z*.28);
  float covered=shelter.w*float(max(abs(xz.x-shelter.x),abs(xz.y-shelter.y))<shelter.z);
  float wrapping=smoothstep(-1.9,-.15,y-nearPlayer.y)*(1.-smoothstep(15.,18.7,y-nearPlayer.y));
  float enabled=step(color.w,shower.z)*(1.-covered)*wrapping;
  ribbon=vec3(uv,enabled*(.58+.42*color.z));
  gl_Position=clip;
}`;
const fragmentSource = `precision highp float;
uniform vec4 nearPlayer, shower;
varying vec3 ribbon;
void main(){
  float width=mix(.91,.67,ribbon.y);
  float edge=1.-smoothstep(.32,width,abs(ribbon.x));
  float alpha=edge*(1.-ribbon.y*.78)*smoothstep(0.,.05,ribbon.y)*ribbon.z*shower.w;
  if(alpha<.011)discard;
  vec3 cold=vec3(.46,.60,.71), silver=vec3(.80,.88,.94);
  gl_FragColor=vec4(mix(cold,silver,nearPlayer.w),alpha);
}`;

const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
let drift = 0;
let rain: Mesh | undefined,
  material: ShaderMaterial,
  clock = 0,
  last = 0;
const pixel = new Vector3(),
  view = new Vector4(),
  shower = new Vector4(),
  shelter = new Vector4();

export function prepareRainMaterial(){
  if(material)return material;
  const native=engine.isWebGPU;
  material = new ShaderMaterial(
    "rain-ribbons",
    scene,
    { vertexSource:native?rainVertexWGSL:vertexSource, fragmentSource:native?rainFragmentWGSL:fragmentSource },
    {
      shaderLanguage:native?ShaderLanguage.WGSL:ShaderLanguage.GLSL,
      attributes: native?["position","uv"]:["position", "uv", "color"],
      uniforms: ["viewProjection", "nearPlayer", "shower", "shelter", "pixel"],
      needAlphaBlending: true,
    },
  );
  material.backFaceCulling = false;
  material.disableDepthWrite = true;
  return material;
}

function create(count: number) {
  const d = new VertexData();
  const positions: number[] = [],
    uvs: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  let seed = 19386;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    return (seed >>> 0) / 4294967296;
  };
  for (let i = 0; i < count; i++) {
    const x = rand() * 52,
      z = rand() * 52,
      length = rand(),
      phase = rand(),
      tint = rand(),
      rank = (i + 0.5) / count;
    for (const [side, end] of [
      [-1, 0],
      [1, 0],
      [-1, 1],
      [1, 1],
    ]) {
      positions.push(x, 0, z);
      uvs.push(side, end);
      colors.push(length, phase, tint, rank);
    }
    const a = 4 * i;
    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  d.positions = positions;
  d.uvs = uvs;
  d.colors = colors;
  d.indices = indices;
  const mesh = new Mesh("moving-rain", scene);
  d.applyToMesh(mesh);
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.isPickable = false;
  mesh.material = prepareRainMaterial();
  return mesh;
}

export function drawRain() {
  const t = world.elapsed;
  const profile = rainVisualProfile(
    sky.rain,
    sky.storm,
    lowPower,
    reduce.matches,
  );
  const active = world.state === "playing" && profile.active;
  if (!active && !rain) return;
  rain ??= create(profile.count);
  if (rain.isEnabled() !== active) rain.setEnabled(active);
  if (!active) {
    last = t;
    return;
  }
  // Integrate speed rather than rescaling absolute time when reduced motion changes.
  const dt = Math.max(0, Math.min(0.08, t - last)) * profile.speed;
  clock = (clock + dt) % 4096;
  drift = (drift + dt * profile.wind) % 52;
  last = t;
  const actor = world.player,
    inside = atBuilding(actor, -0.12);
  const light =
    Math.max(0.08, Math.sin(((world.dayTime - 6) * Math.PI) / 12)) * sky.light;
  material.setVector3(
    "pixel",
    pixel.set(
      2.7 / engine.getRenderWidth(),
      2.7 / engine.getRenderHeight(),
      drift,
    ),
  );
  material.setVector4(
    "nearPlayer",
    view.set(
      actor.x,
      elevation(actor.x, actor.z),
      actor.z,
      Math.max(0.18, light),
    ),
  );
  material.setVector4(
    "shower",
    shower.set(clock, profile.wind, profile.coverage, profile.opacity),
  );
  material.setVector4(
    "shelter",
    shelter.set(
      inside?.x ?? 0,
      inside?.z ?? 0,
      inside?.radius ?? 0,
      Number(!!inside),
    ),
  );
}
