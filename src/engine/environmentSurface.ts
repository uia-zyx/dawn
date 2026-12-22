import { urbanGroundGLSL, urbanGroundDiffuseGLSL } from "./urbanMaterials";
import { materialGrain, mineralSamplingGLSL } from "./materialGrain";
import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase";
import type { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import type { UniformBuffer } from "@babylonjs/core/Materials/uniformBuffer";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { surfaceDetail } from "./surfacePalette";
import { world } from "./state";
type Kind="earth"|"plant"|"blocks";
const reduced=window.matchMedia("(prefers-reduced-motion: reduce)");
let detail:DynamicTexture|undefined, mineral:DynamicTexture|undefined;
function mineralTexture(material:StandardMaterial) {
  if(mineral)return mineral;
  const size=256;
  mineral=new DynamicTexture("shared-stone-concrete-asphalt",size,material.getScene(),true,Texture.TRILINEAR_SAMPLINGMODE);
  mineral.wrapU=mineral.wrapV=Texture.WRAP_ADDRESSMODE;
  mineral.anisotropicFilteringLevel=4;
  const ctx=mineral.getContext(),image=ctx.getImageData(0,0,size,size);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const [r,g,b]=materialGrain(x/size,y/size),i=(y*size+x)*4;
    image.data[i]=r;image.data[i+1]=g;image.data[i+2]=b;image.data[i+3]=255;
  }
  ctx.putImageData(image,0,0);mineral.update(false);
  return mineral;
}
function detailTexture(material:StandardMaterial) {
  if(detail)return detail;
  const size=128;
  detail=new DynamicTexture("shared-environment-detail",size,material.getScene(),true,Texture.TRILINEAR_SAMPLINGMODE);
  detail.wrapU=detail.wrapV=Texture.WRAP_ADDRESSMODE;
  const ctx=detail.getContext(),image=ctx.getImageData(0,0,size,size);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const [r,g,b]=surfaceDetail(x/size,y/size),i=(y*size+x)*4;
    image.data[i]=r;image.data[i+1]=g;image.data[i+2]=b;image.data[i+3]=255;
  }
  ctx.putImageData(image,0,0);detail.update(false);
  return detail;
}
// StandardMaterial integration preserves Babylon lighting, shadow, fog,
// transparency and post-processing. One shared sampler, single draw path.
export class EnvironmentSurface extends MaterialPluginBase{
  private readonly detailMap:Texture;
  private readonly mineralMap?:Texture;
  constructor(material:StandardMaterial,private readonly kind:Kind,private readonly low=false){
    super(material,"DawnEnvironmentSurface_"+kind,108,{},false,false);
    this.doNotSerialize=true;
    this.detailMap=detailTexture(material);
    if(kind!=="plant")this.mineralMap=mineralTexture(material);
    this._pluginManager._addPlugin(this);
    this._enable(true);
  }
  getClassName(){return "DawnEnvironmentSurface_"+this.kind;}
  getAttributes(a:string[]){if(this.kind!=="blocks")a.push("dawnSurface");}
  getSamplers(a:string[]){a.push("dawnSurfaceDetail");if(this.mineralMap)a.push("dawnMineralMap");}
  getUniforms(){
    return {ubo:[{name:"dawnSurfaceParams",size:4,type:"vec4"}],
      vertex:"uniform vec4 dawnSurfaceParams;",fragment:"uniform vec4 dawnSurfaceParams;"};
  }
  bindForSubMesh(b:UniformBuffer){
    const active=world.state==="playing";
    b.updateFloat4("dawnSurfaceParams",active?world.elapsed%4096:0,
      active?world.groundWetness:0,reduced.matches||!active?0:1,this.low?0:1);
    b.setTexture("dawnSurfaceDetail",this.detailMap);
    if(this.mineralMap)b.setTexture("dawnMineralMap",this.mineralMap);
  }
  getCustomCode(stage:string):Record<string,string>|null{
    const tag="// DAWN_SURFACE_"+this.kind+"\n";
    if(stage==="vertex"){
      if(this.kind==="blocks")return null;
      return {
        CUSTOM_VERTEX_DEFINITIONS:tag+"attribute vec4 dawnSurface; varying vec4 dawnSurfaceV;",
        CUSTOM_VERTEX_UPDATE_POSITION:this.kind==="plant"?`
          dawnSurfaceV=dawnSurface;
          // anchored bases and horizontal mats stay on the ground; only
          // standing blades and crown edges move a little with the wind.
          float phase=dawnSurfaceParams.x*1.65+positionUpdated.x*.63+positionUpdated.z*.48;
          float gust=sin(phase)+sin(phase*.47+positionUpdated.z*.22)*.45;
          float bend=dawnSurface.y*dawnSurfaceParams.z*(.08+dawnSurfaceParams.y*.045);
          positionUpdated.x+=gust*bend;
          positionUpdated.z+=cos(phase*.82)*bend*.65;
        `:"dawnSurfaceV=dawnSurface;",
      };
    }
    if(stage!=="fragment")return null;
    const varying=this.kind==="blocks"?"":"varying vec4 dawnSurfaceV;";
    const common=tag+"uniform sampler2D dawnSurfaceDetail; "+varying;
    if(this.kind==="earth")return {
      CUSTOM_FRAGMENT_DEFINITIONS:common+mineralSamplingGLSL+urbanGroundGLSL,
      CUSTOM_FRAGMENT_UPDATE_DIFFUSE:`
        // The extra vertex mask interpolates across cell edges, preserving
        // asphalt, rock, snow, ash, cut lines and field boundaries.
        vec4 cover=clamp(dawnSurfaceV,0.,1.);
        vec2 point=vPositionW.xz;
        vec3 grain=texture2D(dawnSurfaceDetail,point*.74).rgb;
        float dawnMottle=texture2D(dawnSurfaceDetail,point*.067).r;
        float blades=grain.g-.5;
        float stone=grain.b-.5;
        float turf=cover.x;
        float sealed=cover.z;
        float rough=cover.y*(1.-sealed);
        float dirt=cover.w;
        float earthTone=1.+(dawnMottle-.5)*(.17*turf+.19*dirt+.05*rough)
          +(blades*.27*turf+stone*.19*dirt);
        if(rough>.015) {
          float rock=dawnRockDetail(vPositionW,normalize(normalW));
          // Preserve snow highlights without turning the snow into granite.
          float pale=smoothstep(.57,.84,min(baseColor.r,min(baseColor.g,baseColor.b)));
          earthTone+=rough*rock*mix(1.,.32,pale);
        }
        vec3 straw=vec3(1.055,1.018,.92);
        vec3 green=vec3(.91,1.058,.93);
        baseColor.rgb*=earthTone*mix(vec3(1.),mix(green,straw,smoothstep(.15,.83,dawnMottle)),turf*.48);
        // subtle small-scale directional shading of pores, not painted lights
        // or harsh repeated checkerboards.
        baseColor.rgb*=1.-dirt*dawnSurfaceParams.y*.12;
        ${urbanGroundDiffuseGLSL}
      `,
    };
    if(this.kind==="plant")return {
      CUSTOM_FRAGMENT_DEFINITIONS:common,
      CUSTOM_FRAGMENT_UPDATE_DIFFUSE:`
        float grass=dawnSurfaceV.x;
        float dawnMottle=texture2D(dawnSurfaceDetail,vPositionW.xz*.067).r;
        vec3 green=vec3(.91,1.058,.93), straw=vec3(1.055,1.018,.92);
        baseColor.rgb*=mix(vec3(1.),mix(green,straw,smoothstep(.15,.83,dawnMottle)),grass*.48);
        baseColor.rgb*=1.+(dawnMottle-.5)*.11;
        baseColor.rgb*=1.-dawnSurfaceParams.y*(.08+.05*grass);
      `,
    };
    return {
      CUSTOM_FRAGMENT_DEFINITIONS:common+mineralSamplingGLSL,
      CUSTOM_FRAGMENT_UPDATE_DIFFUSE:`
        vec3 norm=abs(normalW);
        // world-space masonry, wood, car and clothing grain; restrained on
        // animated models so skin and costumes keep their intended colours.
        vec2 point=mix(vPositionW.xy,vPositionW.zy,step(norm.z,norm.x));
        point=mix(point,vPositionW.xz,smoothstep(.42,.88,norm.y));
        vec3 grain=texture2D(dawnSurfaceDetail,point*.87).rgb;
        float broad=texture2D(dawnSurfaceDetail,point*.09).r;
        vec3 materials=texture2D(dawnMineralMap,dawnRotate(point)*.61).rgb;
        float chroma=max(baseColor.r,max(baseColor.g,baseColor.b))-min(baseColor.r,min(baseColor.g,baseColor.b));
        float cement=(1.-smoothstep(.06,.22,chroma))*smoothstep(.14,.37,max(baseColor.r,max(baseColor.g,baseColor.b)));
        float rough=(grain.b-.5)*.09+(broad-.5)*.06+(materials.g-.5)*.33*cement;
        baseColor.rgb*=1.+rough;
        baseColor.rgb*=1.-dawnSurfaceParams.y*.065*smoothstep(.42,.88,norm.y);
      `,
    };
  }
}
