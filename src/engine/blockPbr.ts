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
    super(m,"DawnBlockPBR",110,{},false,false);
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
      CUSTOM_FRAGMENT_DEFINITIONS:"varying vec4 dawnPbrV;"+(this.normalMap?materialNormalGLSL:""),
      CUSTOM_FRAGMENT_UPDATE_METALLICROUGHNESS:`
        // DAWN_PBR_INSTANCE: independent metallic and roughness channels.
        metallicRoughness=vec2(dawnPbrV.y,clamp(dawnPbrV.x-dawnPbrV.w*dawnSurfaceParams.y*.72,.085,.99));
      `,
      CUSTOM_FRAGMENT_BEFORE_LIGHTS:this.normalMap?`
        // DAWN_NORMAL_HEIGHT_BLOCKS: authored map layers and local-space
        // cotangent mapping. Smooth paint/glass and pixel silhouettes are
        // not covered in noisy world-space relief.
        float relief=dawnPbrV.z;
        if(relief>.002){
          vec3 n=normalize(normalW);
          vec3 pos=vPositionW,face=abs(n);
          if(dawnPixelLocal.w>.5){pos=dawnPixelLocal.xyz;face=abs(dawnPixelLocalNormal);}
          vec2 uv=face.y>=max(face.x,face.z)?pos.xz:face.x>face.z?pos.zy:pos.xy;
          vec3 px=dFdx(vPositionW),py=dFdy(vPositionW);
          // Relief values are the stable existing semantic material
          // descriptors; layer selection needs no extra instance attribute.
          float layer=2.,rate=.84;
          if(relief>.058){layer=0.;rate=.53;} // mineral rock
          else if(relief>.047){layer=3.;rate=.78;} // soil
          else if(relief>.038){layer=2.;rate=.86;} // concrete
          else if(relief>.034){layer=6.;rate=.95;} // brick
          else if(relief>.025){layer=5.;rate=.70;} // wood
          else if(relief>.010){layer=7.;rate=1.5;} // cloth/rubber
          else {layer=8.;rate=1.05;} // very subtle metal/paint/glass
          uv*=rate;
          vec2 ux=dFdx(uv),uy=dFdy(uv);
          vec2 slope=dawnSurfaceSlope(uv,ux,uy,layer).xy;
          float strength=relief*16.*${artDirection.mineralNormal}*mix(1.,.18,step(500.,vPositionW.y))*
            mix(1.,.33,step(.5,dawnPixelLocal.w))*(1.-dawnSurfaceParams.y*.31);
          vec3 gradient=dawnSlopeGradient(n,px,py,ux,uy,slope)*strength;
          normalW=dawnMappedNormal(n,gradient,.32);
        }
      `:`
        // Small-scale height derivatives perturb the real surface normal
        // used by the PBR BRDF. Glass and paint have almost no relief.
        if(dawnPbrV.z>.001){
          vec3 n=normalize(normalW), weights=abs(n);
          vec2 uv=weights.y>.65?vPositionW.xz:weights.x>weights.z?vPositionW.zy:vPositionW.xy;
          // On moving entities sample the same local face as the pixel artist's
          // pigment; the relief never swims through an animating sleeve.
          if(dawnPixelLocal.w>.5){
            vec3 localFace=abs(dawnPixelLocalNormal);
            uv=localFace.y>=max(localFace.x,localFace.z)?dawnPixelLocal.xz:
              localFace.z>=localFace.x?dawnPixelLocal.xy:dawnPixelLocal.zy;
          }
          vec3 g=texture2D(dawnSurfaceDetail,uv*1.60).rgb;
          float micro=g.b*.7+g.r*.3;
          vec3 dp1=dFdx(vPositionW),dp2=dFdy(vPositionW);
          vec3 r1=cross(dp2,n),r2=cross(n,dp1);
          float denom=dot(dp1,r1);
          if(abs(denom)>1e-6){
            vec3 diff=sign(denom)*(r1*dFdx(micro)+r2*dFdy(micro));
            vec3 perturb=diff/max(abs(denom),1e-6);
            float strength=dawnPbrV.z*${artDirection.mineralNormal}*mix(1.,.12,step(500.,vPositionW.y))*mix(1.,.33,step(.5,dawnPixelLocal.w));
            normalW=normalize(n-perturb*strength/max(1.,length(perturb)*strength/.28));
          }
        }
      `,
    };
  }
}
