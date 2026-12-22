import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase";
import type { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
/** Material properties are instance attributes; different metals, glass
 * panels and concrete volumes stay in the same instanced draw call. */
export class BlockPbr extends MaterialPluginBase {
  constructor(m:PBRMaterial){super(m,"DawnBlockPBR",110,{},true,true);}
  getClassName(){return "DawnBlockPBR";}
  getAttributes(a:string[]){a.push("dawnPbr");}
  getCustomCode(stage:string):Record<string,string>|null{
    if(stage==="vertex")return {
      CUSTOM_VERTEX_DEFINITIONS:"attribute vec4 dawnPbr; varying vec4 dawnPbrV;",
      CUSTOM_VERTEX_UPDATE_POSITION:"dawnPbrV=dawnPbr;",
    };
    if(stage!=="fragment")return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS:"varying vec4 dawnPbrV;",
      CUSTOM_FRAGMENT_UPDATE_METALLICROUGHNESS:`
        // DAWN_PBR_INSTANCE: independent metallic and roughness channels.
        metallicRoughness=vec2(dawnPbrV.y,clamp(dawnPbrV.x-dawnPbrV.w*dawnSurfaceParams.y*.72,.085,.99));
      `,
      CUSTOM_FRAGMENT_BEFORE_LIGHTS:`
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
            float strength=dawnPbrV.z*mix(1.,.12,step(500.,vPositionW.y))*mix(1.,.33,step(.5,dawnPixelLocal.w));
            normalW=normalize(n-perturb*strength/max(1.,length(perturb)*strength/.28));
          }
        }
      `,
    };
  }
}
