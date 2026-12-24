import {heightFogGLSL} from "./heightFogShader";
import {heightFogBindings} from "./heightFog";
import {ShaderLanguage} from "@babylonjs/core/Materials/shaderLanguage";
import {waterVertexWGSL,waterFragmentWGSL} from "./weatherWGSL";
import { valleyLight, sunlightDirection } from "../config/valleyLight";
import { sky } from "./skyState";
import { Vector2,Vector4 } from "@babylonjs/core/Maths/math.vector";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import {VertexBuffer} from "@babylonjs/core/Buffers/buffer";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
import { scene } from "./render";
import { world } from "./state";
import { groundCorner } from "./region";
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
uniform float time,light,rain,sunset,swim,fogDensity,sunElevation;
uniform vec3 fogColor;
uniform vec4 dawnMistProfile,dawnMistGrid,dawnMistKey,dawnMistShaft,dawnMistCanopyGrid;
${heightFogGLSL}
varying vec3 eyeDistance;
uniform vec2 actor,sunRay;
float hash(vec2 p){vec3 a=fract(vec3(p.xyx)*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
float field(vec2 x){
 vec2 i=floor(x),u=fract(x);u=u*u*(3.-2.*u);
 return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+1.),u.x),u.y);
}
// Two differently oriented wave trains and a resolved small ripple.
// Fade sub-pixel octaves before differentiating them; no glitter aliasing.
float waveBand(vec2 q,float footprint,float frequency){
 float visible=1.-smoothstep(.21,.62,footprint*frequency);
 return mix(.5,field(q),visible);
}
float waves(vec2 x,float footprint){
 vec2 a=mat2(.92,.39,-.39,.92)*x*vec2(.65,1.42);
 vec2 b=mat2(.76,-.65,.65,.76)*x*vec2(1.7,.91);
 return waveBand(a+vec2(-time*.31,time*.13),footprint,1.42)*.55
       +waveBand(b+vec2(time*.23,-time*.18),footprint,1.7)*.30
       +waveBand(x*3.6+vec2(-time*.51,-time*.22),footprint,3.6)*.15;
}
void main(){
 // DAWN_WATER_DERIVATIVES + DAWN_WATER_TRANSMISSION
 // Signed actual distance from the water plane to the rendered bed, not
 // shoreline distance. Opaque land/decks are still in the scene depth buffer.
 vec2 dx=dFdx(p),dy=dFdy(p);
 float footprint=max(length(dx),length(dy));
 float r=waves(p,footprint);
 float drx=dFdx(r),dry=dFdy(r),det=dx.x*dy.y-dx.y*dy.x;
 vec2 slope=abs(det)>1e-8?vec2(drx*dy.y-dry*dx.y,dx.x*dry-dy.x*drx)/det*.045:vec2(0.);
 slope*=.83+.28*rain;
 if(depth<.0)discard;
 float d=distance(actor,p);
 float resolvedRing=1.-smoothstep(.14,.36,footprint);
 float swimmer=swim*sin(d*10.-time*5.)*exp(-d*.79)*resolvedRing;
 vec2 fromViewer=p-actor;
 slope+=fromViewer/max(.03,d)*swimmer*.035;
 if(rain>.02){
   vec2 site=p*2.7;
   float seed=hash(floor(site));
   vec2 hit=vec2(.27)+vec2(seed,fract(seed*11.37))*.46;
   float age=fract(time*(1.15+.45*seed)+seed*4.);
   vec2 delta=fract(site)-hit;
   float radial=max(.001,length(delta)),ring=radial-(.045+.39*age);
   slope+=delta/radial*rain*.085*(1.-age)*exp(-abs(ring)*28.)*sin(ring*62.)*resolvedRing;
 }
 slope=clamp(slope,vec2(-.24),vec2(.24));
 vec3 normal=normalize(vec3(-slope.x,1.,-slope.y));
 // Orthographic gameplay view. Fresnel responds to the actual normal rather
 // than one noisy scalar colouring the water with painted glare.
 vec3 viewDir=vec3(0.,.739,.674);
 float cosView=clamp(dot(normal,viewDir),.18,1.);
 // Unresolved tilted microfaces reflect a little sky even from this
 // overhead camera. Use the existing filtered wave profile so soft
 // reflected ripples visibly move across the surface, not the bed.
 float reflectedFace=smoothstep(.35,.69,.5+(r-.5)*1.9+dot(slope,sunRay)*1.3);
 float surfaceCoverage=smoothstep(.08,.72,depth);
 float fresnel=clamp(.035+.965*pow(1.-cosView,5.)
   +surfaceCoverage*(.025+.15*reflectedFace),0.,.35);
 float cloud=field(p*.075+slope*.4+time*.008);
 vec3 sky=mix(vec3(.29,.50,.66),vec3(.90,.58,.32),sunset);
 sky=mix(sky,vec3(.44,.55,.60),rain*.55);
 sky*=.86+cloud*.20;
 // Beer-Lambert optical thickness: source alpha leaves the real mesh bed
 // visible under shallow water; sediments and depth make deeper water opaque.
 float optical=clamp(depth/cosView,0.,4.)*(.92+marsh*1.25+rain*.34);
 float transmitted=exp(-optical);
 float scatterWeight=(1.-fresnel)*(1.-transmitted);
 vec3 scatter=mix(vec3(.075,.37,.38),vec3(.027,.16,.21),smoothstep(.15,1.7,depth));
 scatter=mix(scatter,vec3(.16,.259,.15),marsh*.72);
 float alpha=fresnel+scatterWeight;
 vec3 premult=sky*fresnel+scatter*scatterWeight;
 // Bound glints and make their width grow when the wave is unresolved.
 // Reflection is from the sky/environment lobe, no screen capture pass.
 float horiz=sqrt(max(0.,1.-sunElevation*sunElevation));
 vec3 sunDirection=vec3(sunRay.x*horiz,sunElevation,sunRay.y*horiz);
 vec3 halfVector=normalize(sunDirection+viewDir);
 float glint=pow(max(0.,dot(normal,halfVector)),mix(26.,12.,clamp(rain+footprint*.65,0.,1.)));
 float softRibbon=smoothstep(.60,.95,reflectedFace)*surfaceCoverage;
 float reflectedLight=(.10+.28*sunset)*(glint*.72+softRibbon*.48)*(1.-rain*.65)*(1.-marsh*.65);
 premult+=mix(vec3(.48,.66,.82),vec3(1.,.72,.38),sunset)*reflectedLight;
 alpha=clamp(alpha+reflectedLight*.30,0.,.99);
 // Soft interrupted ripple at the edge, never a repeated white shoreline.
 float foam=(1.-smoothstep(.07,.22,depth))*smoothstep(.035,.085,depth)
   *smoothstep(.58,.88,r)*(.055+rain*.14)*(1.-marsh*.65);
 premult=mix(premult,vec3(.72,.80,.76),foam);alpha=alpha+(1.-alpha)*foam;
 vec3 c=clamp(premult/max(alpha,.001),0.,1.35);
 // Match the native world fog exactly, instead of adding water-only fog
 // proportional to shore distance. Both surface and visible bed get fogged.
 float fogDistance=length(eyeDistance)*fogDensity;
 float clear=exp(-fogDistance*fogDistance);
 float mist=dawnFogClear(vec3(p.x,-.08,p.y),abs(eyeDistance.z),dawnMistProfile,dawnMistGrid);
 vec3 shaded=mix(fogColor,c*light,clear);
 float edgeCoverage=smoothstep(.002,.085,depth);
 gl_FragColor=vec4(mix(dawnShaftTint(fogColor,vec3(p.x,-.08,p.y),abs(eyeDistance.z),dawnMistProfile,dawnMistKey,dawnMistShaft,dawnMistCanopyGrid),shaded,mist),alpha*edgeCoverage);}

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
        samplers:["dawnMistShore","dawnMistCanopy"],
        attributes: ["position", "uv"],
        uniforms: [
          "worldViewProjection",
          "view", "fogDensity", "fogColor", "dawnMistProfile","dawnMistGrid","dawnMistKey","dawnMistShaft","dawnMistCanopyGrid",
          "time",
          "actor", "sunRay",
          "light",
          "rain",
          "sunset",
          "sunElevation",
          "swim",
        ],
        needAlphaBlending:true,
      },
    );
    water.backFaceCulling = false;
    // The full opaque terrain pass has already populated colour and depth.
    // Water is sorted before fire/smoke; do not hide submerged terrain or
    // other transparent effects with an opaque water-plane depth write.
    water.disableDepthWrite=true;
    const direction=new Vector2(), viewPosition=new Vector2();
    const fog=heightFogBindings(scene),inactiveFog=new Vector4(0,0,0,3.2);
    water.setTexture("dawnMistShore",fog.mask);
    water.setTexture("dawnMistCanopy",fog.canopy);
    scene.onBeforeRenderObservable.add(() => {
      const hour=world.dayTime, glow=valleyLight(hour,Math.max(sky.storm,sky.rain*.7,sky.snow*.52));
      const ray=sunlightDirection(hour);
      direction.set(-ray.x,-ray.z).normalize();
      viewPosition.set(world.player.x,world.player.z);
      water!
        .setVector4("dawnMistProfile",world.state==="playing"&&scene.fogEnabled?fog.profile:inactiveFog)
        .setVector4("dawnMistGrid",fog.grid)
        .setVector4("dawnMistKey",fog.key)
        .setVector4("dawnMistShaft",world.state==="playing"&&scene.fogEnabled?fog.shaft:inactiveFog)
        .setVector4("dawnMistCanopyGrid",fog.canopyGrid)
        .setFloat("time", world.elapsed)
        .setFloat("fogDensity", scene.fogEnabled ? scene.fogDensity : 0)
        .setColor3("fogColor", scene.fogColor)
        .setFloat("sunset",glow.warmth)
        .setFloat("sunElevation",Math.max(0,-ray.y))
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
/** Update only the existing shoreline optical-depth attribute after a
 * bed deformation. Land and water retain their current topology, level
 * and tile extent; shared seam vertices read the same authoritative bed. */
export function refreshWaterDepth(c:Chunk){
  const mesh=c.water;
  if(!mesh)return 0;
  const positions=mesh.getVerticesData(VertexBuffer.PositionKind),uv=mesh.getVerticesData(VertexBuffer.UVKind);
  if(!positions||!uv)return 0;
  let changed=0;
  for(let i=0,j=0;i<positions.length;i+=3,j+=2){
    const depth=Math.fround(-.08-(groundCorner(positions[i],positions[i+2])-.025));
    if(Math.fround(uv[j])!==depth){uv[j]=depth;changed++;}
  }
  if(changed)mesh.updateVerticesData(VertexBuffer.UVKind,uv,false,false);
  return changed;
}
export function surface(c:Chunk,tiles:number[]){
  c.water?.dispose();
  if(!tiles.length)return;
  const water=prepareWaterMaterial();
  const mesh = (c.water = new Mesh("river", scene)),
    data = new VertexData();
  mesh.alwaysSelectAsActiveMesh = false;
  mesh.isPickable=false;mesh.alphaIndex=1;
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
    const t=c.corners[k];
    // Land uses y=groundCorner-.025; interpolate exactly the same
    // triangles here so alpha tracks real lakebed height, not signed shore.
    uv.push(-.08-(groundCorner(x,z)-.025),t.wet?1:0);
    return n;
  }
  for(let i=0;i<tiles.length;i+=2){
    const x=tiles[i],z=tiles[i+1],a=vertex(x,z),b=vertex(x+1,z),
      d=vertex(x,z+1),f=vertex(x+1,z+1);
    indices.push(a,b,d,b,f,d);
  }
  data.positions = positions;
  data.indices = indices;
  data.applyToMesh(mesh);
  // Only depth/marsh vertex attributes can change; geometry stays static.
  mesh.setVerticesData(VertexBuffer.UVKind,uv,true,2);
  mesh.material = water;
}
