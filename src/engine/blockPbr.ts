import {materialResponseGLSL} from "../config/pbrSurfaces";
import { artDirection } from "../config/artDirection";
import { normalAtlas,materialNormalGLSL } from "./materialNormals";
import type { Texture } from "@babylonjs/core/Materials/Textures/texture";
import type { UniformBuffer } from "@babylonjs/core/Materials/uniformBuffer";
import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase";
import type { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
/** Material properties are instance attributes; different metals, glass
 * panels and concrete volumes stay in the same instanced draw call. */
export class BlockPbr extends MaterialPluginBase {
  private normalMap?:Texture;
  constructor(m:PBRMaterial){
    super(m,"DawnBlockPBR",113,{},false,false);
    this.normalMap=normalAtlas(m);
    this._pluginManager._addPlugin(this);
    this._enable(true);
  }
  getSamplers(a:string[]){if(this.normalMap)a.push("dawnNormalHeightMap");}
  bindForSubMesh(b:UniformBuffer){if(this.normalMap)b.setTexture("dawnNormalHeightMap",this.normalMap);}
  getClassName(){return "DawnBlockPBR";}
  getAttributes(a:string[]){a.push("dawnPbr");}
  getCustomCode(stage:string):Record<string,string>|null{
    if(stage==="vertex")return {
      CUSTOM_VERTEX_DEFINITIONS:"attribute vec4 dawnPbr; varying vec4 dawnPbrV;",
      CUSTOM_VERTEX_UPDATE_POSITION:"dawnPbrV=dawnPbr;",
    };
    if(stage!=="fragment")return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS:"varying vec4 dawnPbrV; float dawnBlockRoughness;"+materialResponseGLSL+(this.normalMap?materialNormalGLSL:""),
      CUSTOM_FRAGMENT_UPDATE_METALLICROUGHNESS:`
        // DAWN_PBR_INSTANCE: independent metallic and roughness channels.
        metallicRoughness=vec2(dawnPbrV.y,dawnBlockRoughness);
      `,
      CUSTOM_FRAGMENT_BEFORE_LIGHTS:`
        // DAWN_SEMANTIC_WEATHER: evaluated after the pixel entity palette.
        // Calculate footprint once from the same material-space face used
        // by the normal atlas; no new texture sample just to filter gloss.
        vec3 dawnMaterialN=normalize(normalW);
        vec3 dawnMaterialPos=vPositionW,dawnMaterialFace=abs(dawnMaterialN);
        if(dawnPixelLocal.w>.5){dawnMaterialPos=dawnPixelLocal.xyz;dawnMaterialFace=abs(dawnPixelLocalNormal);}
        vec2 dawnMaterialUV=dawnMaterialFace.y>=max(dawnMaterialFace.x,dawnMaterialFace.z)?dawnMaterialPos.xz:
          dawnMaterialFace.x>dawnMaterialFace.z?dawnMaterialPos.zy:dawnMaterialPos.xy;
        // The small facets on fabric/metal are less often resolved than
        // masonry or wood at the same camera distance.
        float dawnMaterialRate=dawnPbrV.z>.058?.53:dawnPbrV.z>.047?.78:dawnPbrV.z>.038?.86:
          dawnPbrV.z>.034?.95:dawnPbrV.z>.025?.70:dawnPbrV.z>.010?1.5:1.05;
        // Local entities keep their authored material-space UVs, stationary world surfaces de-tile.
        if(dawnPixelLocal.w<.5)dawnMaterialUV=dawnDomain(dawnMaterialUV).uv;
        dawnMaterialUV*=dawnMaterialRate;
        vec2 dawnMaterialDX=dFdx(dawnMaterialUV),dawnMaterialDY=dFdy(dawnMaterialUV);
        float dawnFootprint=max(length(dawnMaterialDX),length(dawnMaterialDY));
        vec3 dawnResponse=dawnMaterialResponse(dawnPbrV,dawnSurfaceParams.y,dawnMaterialN.y,dawnFootprint);
        dawnBlockRoughness=dawnResponse.x;
        surfaceAlbedo*=dawnResponse.y;
      `+(this.normalMap?`
        // DAWN_NORMAL_HEIGHT_BLOCKS: authored map layers and local-space
        // cotangent mapping. Smooth paint/glass and pixel silhouettes are
        // not covered in noisy world-space relief.
        float relief=dawnPbrV.z;
        vec3 px=dFdx(vPositionW),py=dFdy(vPositionW);
        if(relief>.002&&dawnResponse.z>.005){
          vec3 n=dawnMaterialN;
          // Relief values are the stable existing semantic material
          // descriptors; layer selection needs no extra instance attribute.
          float layer=2.;
          if(relief>.058){layer=0.;} // mineral rock
          else if(relief>.047){layer=3.;} // soil
          else if(relief>.038){layer=2.;} // concrete
          else if(relief>.034){layer=6.;} // brick
          else if(relief>.025){layer=5.;} // wood
          else if(relief>.010){layer=7.;} // cloth/rubber
          else {layer=8.;} // very subtle metal/paint/glass
          vec2 slope=dawnSurfaceSlope(dawnMaterialUV,dawnMaterialDX,dawnMaterialDY,layer).xy;
          float strength=relief*16.*${artDirection.mineralNormal}*mix(1.,.18,step(500.,vPositionW.y))*
            mix(1.,.33,step(.5,dawnPixelLocal.w))*dawnResponse.z;
          vec3 gradient=dawnSlopeGradient(n,px,py,dawnMaterialDX,dawnMaterialDY,slope)*strength;
          normalW=dawnMappedNormal(n,gradient,.32);
        }
      `:`
        // Small-scale height derivatives perturb the real surface normal
        // used by the PBR BRDF. Glass and paint have almost no relief.
        vec3 g=texture2D(dawnSurfaceDetail,dawnMaterialUV).rgb;
        float micro=g.b*.7+g.r*.3;
        vec3 dp1=dFdx(vPositionW),dp2=dFdy(vPositionW);
        float microDX=dFdx(micro),microDY=dFdy(micro);
        if(dawnPbrV.z>.001&&dawnResponse.z>.005){
          vec3 n=dawnMaterialN;
          vec3 r1=cross(dp2,n),r2=cross(n,dp1);
          float denom=dot(dp1,r1);
          if(abs(denom)>1e-6){
            vec3 diff=sign(denom)*(r1*microDX+r2*microDY);
            vec3 perturb=diff/max(abs(denom),1e-6);
            float strength=dawnPbrV.z*${artDirection.mineralNormal}*mix(1.,.12,step(500.,vPositionW.y))*mix(1.,.33,step(.5,dawnPixelLocal.w))*dawnResponse.z;
            normalW=normalize(n-perturb*strength/max(1.,length(perturb)*strength/.28));
          }
        }
      `),
    };
  }
}
