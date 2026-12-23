import {Mesh} from "@babylonjs/core/Meshes/mesh";
import {DynamicQuadBounds} from "./dynamicQuadBounds";
import {StandardMaterial} from "@babylonjs/core/Materials/standardMaterial";
import {Material} from "@babylonjs/core/Materials/material";
import {Texture} from "@babylonjs/core/Materials/Textures/texture";
import {RawTexture} from "@babylonjs/core/Materials/Textures/rawTexture";
import {VertexBuffer} from "@babylonjs/core/Buffers/buffer";
import {Vector3} from "@babylonjs/core/Maths/math.vector";
import {Color3} from "@babylonjs/core/Maths/math.color";
import {scene,camera,lowPower} from "./render";
import {effectAppearance,type SoftParticle,type EffectKind} from "../config/effectDesign";
import {world} from "./state";
export const softParticles:SoftParticle[]=[];
type EmberSprite={x:number;y:number;z:number;alpha:number;size:number;angle:number;color:number};
const fireEmbers:SoftParticle[]=Array.from({length:48},()=>({
  kind:"spark",x:0,y:0,z:0,vx:0,vy:0,vz:0,life:1,age:0,size:.05,spin:0,angle:0,color:0xffba70,ground:0
}));
const emberAlpha=new Float32Array(fireEmbers.length);
const emberIndex=new Map(fireEmbers.map((p,i)=>[p,i]));
let emberCount=0;
export function beginFireEmbers(){emberCount=0;}
export function putFireEmber(e:EmberSprite){
 if(emberCount>=(lowPower?12:48)||e.alpha<.015)return;
 const i=emberCount++,p=fireEmbers[i];
 p.x=e.x;p.y=e.y;p.z=e.z;p.size=e.size;p.angle=e.angle;p.color=e.color;
 emberAlpha[i]=e.alpha;
}
export function fireEmberCount(){return emberCount;}

const kinds:EffectKind[]=["dust","splash","spark","smoke","chip","leaf"];
export const softParticleCap=()=>lowPower?96:192;
export const effectDiagnostics={active:0,drawn:0,emitted:0,skipped:0};
let mesh:Mesh|undefined,quadBounds:DynamicQuadBounds|undefined;
const visible:SoftParticle[]=[];
const pos=new Float32Array(192*4*3),uv=new Float32Array(192*4*2),colors=new Float32Array(192*4*4);
const indices:number[]=[];
const right=Vector3.Zero(),up=Vector3.Zero(),forward=Vector3.Zero(),baseRight=new Vector3(1,0,0),baseUp=new Vector3(0,1,0),baseForward=new Vector3(0,0,1);
function atlas(){
 const tile=32,pixels=new Uint8Array(tile*3*tile*2*4);
 for(let k=0;k<kinds.length;k++)for(let y=0;y<tile;y++)for(let x=0;x<tile;x++){
  const a=(x+.5)/tile*2-1,b=(y+.5)/tile*2-1,r=Math.hypot(a,b);
  const irregular=.85+.10*Math.sin(a*7+b*5+k)+.08*Math.sin(a*13-b*10);
  let alpha=0;
  if(k===0||k===3)alpha=Math.pow(Math.max(0,1-r/irregular),k===0?1.65:1.2);
  if(k===1||k===2)alpha=Math.max(0,1-Math.hypot(a*(k===2?2.1:1.5),b))**.62;
  if(k===4)alpha=Math.max(0,1-Math.max(Math.abs(a),Math.abs(b))/.77)**.40;
  if(k===5)alpha=Math.max(0,1-Math.hypot(a*1.3,b))**.46;
  const i=((Math.floor(k/3)*tile+y)*tile*3+(k%3)*tile+x)*4;
  pixels[i]=pixels[i+1]=pixels[i+2]=255;pixels[i+3]=Math.round(alpha*255);
 }
 const t=RawTexture.CreateRGBATexture(pixels,tile*3,tile*2,scene,false,false,Texture.BILINEAR_SAMPLINGMODE);
 t.hasAlpha=true;t.wrapU=t.wrapV=Texture.CLAMP_ADDRESSMODE;return t;
}
function ensure(){
 if(mesh)return;
 const m=new Mesh("dawn-action-particles",scene);
 m.isPickable=false;m.alwaysSelectAsActiveMesh=true;m.hasVertexAlpha=true;
 const mat=new StandardMaterial("soft gameplay effects atlas",scene);
 mat.diffuseTexture=atlas();mat.useAlphaFromDiffuseTexture=true;mat.disableLighting=true;
 mat.diffuseColor=Color3.White();mat.emissiveColor=Color3.Black();mat.specularColor=Color3.Black();
 mat.backFaceCulling=false;mat.disableDepthWrite=true;mat.transparencyMode=Material.MATERIAL_ALPHABLEND;
 m.material=mat;mesh=m;
 for(let i=0;i<192;i++){const j=i*4;indices.push(j,j+1,j+2,j,j+2,j+3);}
 m.setVerticesData(VertexBuffer.PositionKind,pos,true);m.setVerticesData(VertexBuffer.UVKind,uv,true);
 m.setVerticesData(VertexBuffer.ColorKind,colors,true);m.setIndices(indices);
 quadBounds=new DynamicQuadBounds(m);quadBounds.update(pos,0);
 scene.onBeforeRenderObservable.add(draw);
}
export function prepareEffectSprites(){ensure();return mesh!;}
function draw(){
 if(!mesh)return;
 if(world.state!=="playing"||(!softParticles.length&&!emberCount)){quadBounds!.update(pos,0);effectDiagnostics.drawn=0;effectDiagnostics.active=softParticles.length;const canvas=document.getElementById("game");if(canvas&&canvas.dataset.effectSprites!=="0")canvas.dataset.effectSprites="0";return;}
 visible.length=0;
 for(const p of softParticles)if(Math.hypot(p.x-world.player.x,p.z-world.player.z)<44)visible.push(p);
 const remaining=softParticleCap()-visible.length;
 for(let i=0;i<Math.min(remaining,emberCount);i++)visible.push(fireEmbers[i]);
 const matrix=camera.getWorldMatrix();
 Vector3.TransformNormalToRef(baseRight,matrix,right);Vector3.TransformNormalToRef(baseUp,matrix,up);
 Vector3.TransformNormalToRef(baseForward,matrix,forward);
 visible.sort((a,b)=>((b.x-a.x)*forward.x+(b.y-a.y)*forward.y+(b.z-a.z)*forward.z));
 let used=0;
 for(const p of visible){
  const ember=emberIndex.get(p);
  const shape=ember===undefined?effectAppearance(p):{width:p.size,height:p.size*1.7,alpha:emberAlpha[ember]};
  if(shape.alpha<.012)continue;
  const k=kinds.indexOf(p.kind),ca=Math.cos(p.angle),sa=Math.sin(p.angle),h=shape.height*.5,w=shape.width*.5;
  const red=((p.color>>16)&255)/255,green=((p.color>>8)&255)/255,blue=(p.color&255)/255;
  for(let i=0;i<4;i++){
   const a=(i===0||i===3?-1:1)*w,b=(i<2?-1:1)*h;
   const x=a*ca-b*sa,y=a*sa+b*ca,j=used*4+i;
   pos[j*3]=p.x+right.x*x+up.x*y;pos[j*3+1]=p.y+right.y*x+up.y*y;pos[j*3+2]=p.z+right.z*x+up.z*y;
   uv[j*2]=(k%3+(i===0||i===3?.015:.985))/3;uv[j*2+1]=(Math.floor(k/3)+(i<2?.015:.985))/2;
   colors[j*4]=red;colors[j*4+1]=green;colors[j*4+2]=blue;colors[j*4+3]=shape.alpha;
  }
  if(++used>=softParticleCap())break;
 }
 // Fixed-size buffers are reused; transparent unused quads do not allocate nodes.
 for(let i=used*16;i<colors.length;i+=4)colors[i+3]=0;
 if(used){
  mesh.updateVerticesData(VertexBuffer.PositionKind,pos,false);mesh.updateVerticesData(VertexBuffer.UVKind,uv,false);
  mesh.updateVerticesData(VertexBuffer.ColorKind,colors,false);
 }
 quadBounds!.update(pos,used);
 effectDiagnostics.active=softParticles.length;effectDiagnostics.drawn=used;
 const canvas=document.getElementById("game");
 if(canvas&&canvas.dataset.effectSprites!==String(used))canvas.dataset.effectSprites=String(used);
}
