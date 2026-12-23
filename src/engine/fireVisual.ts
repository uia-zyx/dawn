import { brushLife } from "../config/brushSpread";
import { CreatePlane } from "@babylonjs/core/Meshes/Builders/planeBuilder";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
import { scene } from "./render";
import { elevation } from "./region";
import { world } from "./state";
import { waterDepth } from "./river";

const vertexSource=`precision highp float;
attribute vec3 position; attribute vec2 uv;
uniform mat4 world,worldViewProjection,view;
varying vec2 tex; varying vec2 phase; varying float depth;
void main(){
 tex=uv; phase=world[3].xz;
 depth=length((view*world*vec4(position,1.)).xyz);
 gl_Position=worldViewProjection*vec4(position,1.);
}`;
const fragmentSource=`precision highp float;
varying vec2 tex; varying vec2 phase; varying float depth;
uniform float time,style,fogDensity;
uniform vec3 fogColor;
float hash(vec2 p){vec3 a=fract(vec3(p.xyx)*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
float noise2(vec2 p){
 vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
void main(){
 float salt=hash(floor(phase*13.));
 float t=time*(style<.5?2.8:.7)+salt*13.;
 float v=tex.y; vec2 p=tex*2.-1.;
 float a=0.;vec3 c=vec3(1.,.55,.10);
 if(style<.5){
   float flow=noise2(vec2(tex.x*6.+salt*3.,v*4.-t));
   float cut=noise2(vec2(tex.x*13.+salt*5.,v*8.-t*1.7));
   float sill=(1.-v)*(.55+flow*.50);
   float swing=.18*sin(v*8.-t)+.24*(flow-.5);
   float flame=sill-abs(p.x+swing)+cut*.22;
   float fade=smoothstep(0.,.09,v)*(1.-smoothstep(.76,1.,v));
   a=smoothstep(-.075,.11,flame)*fade;
   float core=smoothstep(.04,.40,flame)*(1.-smoothstep(.30,.87,v));
   c=mix(vec3(.94,.16,.018),vec3(1.,.65,.08),smoothstep(.0,.36,flame));
   c=mix(c,vec3(1.,.98,.65),core*.97);
 }else if(style<1.5){
   float radius=length(p);
   float n=noise2(tex*9.+salt*15.+vec2(t*.3,-t));
   float cells=noise2(tex*22.+salt*25.);
   float hot=smoothstep(.51,.91,n*.7+cells*.30);
   a=(1.-smoothstep(.58,1.,radius))*(.16+.63*hot);
   c=mix(vec3(.26,.044,.008),vec3(.99,.33,.045),hot);
 }else{
   float n=noise2(tex*4.+vec2(t*.42,-t*.5)+salt*9.);
   float r=length(p+vec2(.12*sin(t+v*5.),0.));
   a=(1.-smoothstep(.25,1.,r))*(.17+.19*n);
   c=mix(vec3(.18,.15,.13),vec3(.41,.39,.35),n);
 }
 a*=exp(-pow(depth*fogDensity,2.));
 if(a<.018)discard;
 gl_FragColor=vec4(c,a);
}`;
type Style=0|1|2;
type Sprite={mesh:Mesh;style:Style};
const pools:Record<Style,Sprite[]>={0:[],1:[],2:[]};
const used:Record<Style,number>={0:0,1:0,2:0};
const mats=new Map<Style,ShaderMaterial>();
const caps:Record<Style,number>={0:64,1:64,2:16};
type Visual={x:number;y:number;z:number;w:number;h:number;style:Style};
export const fireVisuals:Visual[]=[];
function mat(style:Style){
  let material=mats.get(style);
  if(!material){
    material=new ShaderMaterial("animatedFire-"+style,scene,{vertexSource,fragmentSource},{
      attributes:["position","uv"],uniforms:["world","worldViewProjection","view","time","style","fogDensity","fogColor"],
      needAlphaBlending:true
    });
    material.backFaceCulling=false;material.disableDepthWrite=true;
    material.setFloat("style",style);
    mats.set(style,material);
  }
  return material;
}
/** Share one compiled program across flame, ember and smoke materials. */
export function prepareFireMaterials(){return [mat(0),mat(1),mat(2)] as const;}
function add(v:Visual){
  if(used[v.style]>=caps[v.style])return;
  fireVisuals.push(v);
  let entry=pools[v.style][used[v.style]++];
  if(!entry){
    const mesh=CreatePlane("fire-texture",{size:1},scene);
    mesh.material=mat(v.style);
    if(v.style===1)mesh.rotation.x=Math.PI*.5;
    else mesh.billboardMode=Mesh.BILLBOARDMODE_ALL;
    mesh.isPickable=false;
    entry={mesh,style:v.style};pools[v.style].push(entry);
  }
  const m=entry.mesh;
  m.position.set(v.x,v.y,v.z);
  m.scaling.set(v.w,v.h,1);
  m.setEnabled(true);
}
function end(){
  for(const style of [0,1,2] as const)
    for(let i=used[style];i<pools[style].length;i++)pools[style][i].mesh.setEnabled(false);
  for(const m of mats.values())m.setFloat("time",world.elapsed).setFloat("fogDensity",scene.fogDensity).setColor3("fogColor",scene.fogColor);
}
export function clearFireVisuals(){
  used[0]=used[1]=used[2]=0;fireVisuals.length=0;end();
}
export function updateFireVisuals(){
  used[0]=used[1]=used[2]=0;fireVisuals.length=0;
  const nearby=(x:number,z:number)=>Math.hypot(x-world.player.x,z-world.player.z)<30;
  for(const f of world.fires){
    if(f.until<=world.elapsed||!nearby(f.x,f.z)&&!f.cells?.length)continue;
    if(f.origin&&f.start!==undefined&&world.elapsed<f.start){
      const t=Math.max(0,Math.min(1,1-(f.start-world.elapsed)/.65));
      const x=f.origin.x+(f.x-f.origin.x)*t,z=f.origin.z+(f.z-f.origin.z)*t;
      add({x,z,y:elevation(x,z)+.82+Math.sin(t*Math.PI)*1.25,w:.32,h:.54,style:0});
      continue;
    }
    if(f.cells?.length){
      const active=f.cells.filter(c=>world.elapsed-c.born<brushLife&&nearby(c.x,c.z));
      const stride=Math.max(1,Math.ceil(active.length/45));
      for(let i=0;i<active.length;i+=stride){
        const c=active[i],age=world.elapsed-c.born,base=elevation(c.x,c.z);
        const seed=(Math.sin(c.x*77.1+c.z*17.53)*34133)%1;
        const jitterX=Math.sin(seed*43.3)*.33,jitterZ=Math.cos(seed*56.1)*.33;
        const scale=Math.max(.18,Math.min(1,age*2.7,(brushLife-age)*.8));
        add({x:c.x+jitterX*.5,z:c.z+jitterZ*.5,y:base+.05,w:1.55,h:1.55,style:1});
        add({x:c.x+jitterX,z:c.z+jitterZ,
          y:base+.50*scale,w:(.61+.32*Math.abs(seed))*scale,
          h:(.69+.38*Math.abs(Math.sin(seed*17+world.elapsed*4)))*scale,style:0});
        if(i%Math.max(4,stride*5)===0)add({x:c.x+jitterX,z:c.z+jitterZ,y:base+1.15,w:.9,h:1.24,style:2});
      }
      continue;
    }
    const strong=!!f.origin,base=elevation(f.x,f.z);
    const span=strong?4.7:f.brush?2.4:1.35;
    const fade=Math.min(1,Math.max(.15,(f.until-world.elapsed)*.6));
    add({x:f.x,z:f.z,y:base+.046,w:span,h:span,style:1});
    for(let i=0;i<(strong?18:f.brush?10:4);i++){
      const a=i*2.39996,r=(.17+(i%7)/6*.7)*span*.48;
      const x=f.x+Math.cos(a)*r,z=f.z+Math.sin(a)*r;
      const h=(.74+.34*Math.sin(i*3.1+world.elapsed*4.2))*(f.brush?.84:1.35)*fade;
      add({x,z,y:elevation(x,z)+h*.46,w:strong?.78:.66,h,style:0});
    }
    for(let i=0;i<(strong?4:2);i++){
      const p=(world.elapsed*.52+i*.27)%1, size=.64+p*1.25;
      add({x:f.x+p*.89,z:f.z+p*.18,y:base+.72+p*2.2,w:size,h:size*1.15,style:2});
    }
  }
  for(const car of world.cars){
    if(!(car.fire&&car.fire>0)||!nearby(car.x,car.z)||waterDepth(car)>.10)continue;
    const x=car.x+Math.sin(car.angle)*1.13,z=car.z+Math.cos(car.angle)*1.13,y=elevation(x,z)+.9;
    for(let i=0;i<5;i++)add({x:x+(i-2)*.24*Math.cos(car.angle),z:z-(i-2)*.24*Math.sin(car.angle),
      y:y+.52,w:.75,h:1.38,style:0});
    add({x:x+.15,z,y:y+1.6,w:1.6,h:2.1,style:2});
  }
  end();
}
