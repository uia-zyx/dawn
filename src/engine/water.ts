import {heightFogGLSL} from "./heightFogShader";
import {heightFogBindings} from "./heightFog";
import {ShaderLanguage} from "@babylonjs/core/Materials/shaderLanguage";
import {waterVertexWGSL,waterFragmentWGSL} from "./weatherWGSL";
import { valleyLight, sunlightDirection } from "../config/valleyLight";
import { sky } from "./skyState";
import { Vector2,Vector4 } from "@babylonjs/core/Maths/math.vector";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
import { scene } from "./render";
import { world } from "./state";
import { swimming, waterDepth } from "./river";
import type { Chunk } from "./types";
const vertexSource = `precision highp float;
attribute vec3 position;
attribute vec2 uv;
uniform mat4 worldViewProjection,view;
varying vec3 eyeDistance;
varying vec2 p;
varying float depth;varying float marsh;
void main(){p=position.xz;depth=uv.x;marsh=uv.y;eyeDistance=(view*vec4(position,1.)).xyz;gl_Position=worldViewProjection*vec4(position,1.);}`;
const fragmentSource = `precision highp float;
varying vec2 p;
varying float depth;varying float marsh;
uniform float time,light,rain,sunset,swim,fogDensity;
uniform vec3 fogColor;
uniform vec4 dawnMistProfile,dawnMistGrid,dawnMistKey;
${heightFogGLSL}
varying vec3 eyeDistance;
uniform vec2 actor,sunRay;
float hash(vec2 p){vec3 a=fract(vec3(p.xyx)*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
float field(vec2 x){
 vec2 i=floor(x),u=fract(x);u=u*u*(3.-2.*u);
 return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+1.),u.x),u.y);
}
float waves(vec2 x){
 vec2 q=x*vec2(.8,2.4);
 return field(q+vec2(-time*.4,time*.16))*.53+field(q*2.7+time*.45)*.26+field(q*6.4-time*.75)*.14+field(q*13.+time)*.07;
}
void main(){
 // Interpolate the same signed shore as the terrain triangles. Do not
 // render whole rectangular tiles above dry ground.
 // DAWN_WATER_DERIVATIVES: one multi-octave wave sample, not three.
 // Recover world-space wave slope from screen derivatives. The derivative
 // also naturally averages features smaller than a rendered pixel.
 float r=waves(p);
 vec2 dx=dFdx(p),dy=dFdy(p);
 float drx=dFdx(r),dry=dFdy(r),det=dx.x*dy.y-dx.y*dy.x;
 vec2 slope=abs(det)>1e-8?vec2(drx*dy.y-dry*dx.y,dx.x*dry-dy.x*drx)/det*.05:vec2(0.);
 slope=clamp(slope,vec2(-.45),vec2(.45));
 if(depth<.12)discard;
 float d=distance(actor,p);
 float rip=swim*sin(d*15.-time*6.)*exp(-d*.79);
 float n=slope.y*5.+slope.x*2.+rip;
 if(rain>.02){
   vec2 site=p*2.7;
   float seed=hash(floor(site));
   vec2 hit=vec2(.27)+vec2(seed,fract(seed*11.37))*.46;
   float age=fract(time*(1.15+.45*seed)+seed*4.);
   float ring=distance(fract(site),hit)-(.045+.39*age);
   n+=rain*.26*(1.-age)*exp(-abs(ring)*46.)*sin(ring*126.);
 }
 float shallow=1.-smoothstep(-.2,4.7,depth+.3*n);
 vec3 c=mix(vec3(.025,.105,.165),vec3(.22,.40,.34),shallow);
 c=mix(c,vec3(.155,.24,.13),marsh*.75);
 float clouds=field(p*.11+slope*1.1+time*.009);
 vec3 sky=mix(vec3(.25,.43,.58),vec3(.97,.49,.21),sunset);
 float reflection=clamp(.17+.37*clouds+.27*n,.07,.79)*(1.-marsh*.52);
 c=mix(c,sky,reflection);
 float glitter=smoothstep(.28,.92,n)*(.35+.5*clouds);
 c+=mix(vec3(.48,.65,.76),vec3(1.,.71,.36),sunset)*glitter*(1.-marsh*.8)*(1.-rain*.42);
 vec2 fromViewer=p-actor;
 float line=abs(fromViewer.x*sunRay.y-fromViewer.y*sunRay.x);
 float waterLane=1.-smoothstep(.8,2.4+d*.17,line);
 float forward=dot(fromViewer,sunRay);
 float gold=sunset*waterLane*smoothstep(-3.,4.,forward)*(1.-rain*.74)*(1.-marsh*.8);
 c+=vec3(.72,.31,.095)*gold*smoothstep(.04,.44,n+.20*clouds);
 float breaker=(1.-smoothstep(.13,.60,depth+.24*n))*smoothstep(.39,.76,r+.12*n)*(1.-marsh*.6);
 c+=vec3(.40,.48,.43)*breaker;
 // The custom material must apply the scene's EXP2 fog explicitly.
 float fogDistance=length(eyeDistance)*(fogDensity > 0. ? fogDensity+.003+.004*smoothstep(0.,12.,depth) : 0.);
 float clear=exp(-fogDistance*fogDistance);
 float mist=dawnFogClear(vec3(p.x,-.08,p.y),abs(eyeDistance.z),dawnMistProfile,dawnMistGrid);
 vec3 shaded=mix(fogColor,c*light,clear);
 gl_FragColor=vec4(mix(dawnFogTint(fogColor,dawnMistKey),shaded,mist),1.);}
`;
let water: ShaderMaterial | undefined;
/** Allocate the shared water shader before the first streamed river tile. */
export function prepareWaterMaterial(){
  if (!water) {
    const native=scene.getEngine().isWebGPU;
    water = new ShaderMaterial(
      "river",
      scene,
      { vertexSource:native?waterVertexWGSL:vertexSource, fragmentSource:native?waterFragmentWGSL:fragmentSource },
      {
        shaderLanguage:native?ShaderLanguage.WGSL:ShaderLanguage.GLSL,
        samplers:["dawnMistShore"],
        attributes: ["position", "uv"],
        uniforms: [
          "worldViewProjection",
          "view", "fogDensity", "fogColor", "dawnMistProfile","dawnMistGrid","dawnMistKey",
          "time",
          "actor", "sunRay",
          "light",
          "rain",
          "sunset",
          "swim",
        ],
      },
    );
    water.backFaceCulling = false;
    const direction=new Vector2(), viewPosition=new Vector2();
    const fog=heightFogBindings(scene),inactiveFog=new Vector4(0,0,0,3.2);
    water.setTexture("dawnMistShore",fog.mask);
    scene.onBeforeRenderObservable.add(() => {
      const hour=world.dayTime, glow=valleyLight(hour,Math.max(sky.storm,sky.rain*.7,sky.snow*.52));
      const ray=sunlightDirection(hour);
      direction.set(-ray.x,-ray.z).normalize();
      viewPosition.set(world.player.x,world.player.z);
      water!
        .setVector4("dawnMistProfile",world.state==="playing"&&scene.fogEnabled?fog.profile:inactiveFog)
        .setVector4("dawnMistGrid",fog.grid)
        .setVector4("dawnMistKey",fog.key)
        .setFloat("time", world.elapsed)
        .setFloat("fogDensity", scene.fogEnabled ? scene.fogDensity : 0)
        .setColor3("fogColor", scene.fogColor)
        .setFloat("sunset",glow.warmth)
        .setVector2("actor",viewPosition)
        .setVector2("sunRay",direction)
        .setFloat(
          "light",
          0.12 + (1.-glow.dark)*.25 + glow.warmth*.31 + .67*glow.sun,
        )
        .setFloat("rain", sky.rain)
        .setFloat("swim", world.player.car && waterDepth(world.player.car)>.03
          ? Math.min(1.5,Math.abs(world.player.car.speed)*.27)
          : Number(!world.player.car && world.player.moving && swimming(world.player)));
    });
  }
  return water!;
}
export function surface(c:Chunk,tiles:number[]){
  c.water?.dispose();
  if(!tiles.length)return;
  const water=prepareWaterMaterial();
  const mesh = (c.water = new Mesh("river", scene)),
    data = new VertexData();
  mesh.alwaysSelectAsActiveMesh = false;
  const positions: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  // Adjacent water tiles share their exact corner depth/marsh vertex.
  // Same indices and shoreline, up to 75% fewer uploaded vertices.
  const vertices=new Int32Array(33*33);vertices.fill(-1);
  function vertex(x:number,z:number){
    const k=(x-c.x0)*33+z-c.z0;
    if(vertices[k]>=0)return vertices[k];
    const n=positions.length/3;vertices[k]=n;
    positions.push(x,-.08,z);
    const t=c.corners[k];uv.push(-t.edge,t.wet?1:0);
    return n;
  }
  for(let i=0;i<tiles.length;i+=2){
    const x=tiles[i],z=tiles[i+1],a=vertex(x,z),b=vertex(x+1,z),
      d=vertex(x,z+1),f=vertex(x+1,z+1);
    indices.push(a,b,d,b,f,d);
  }
  data.positions = positions;
  data.uvs = uv;
  data.indices = indices;
  data.applyToMesh(mesh);
  mesh.material = water;
}
