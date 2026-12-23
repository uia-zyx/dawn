import "@babylonjs/core/Engines/Extensions/engine.rawTexture";
import {RawTexture2DArray} from "@babylonjs/core/Materials/Textures/rawTexture2DArray";
import {Texture} from "@babylonjs/core/Materials/Textures/texture";
import type {Material} from "@babylonjs/core/Materials/material";
import type {Scene} from "@babylonjs/core/scene";
import {buildMaterialNormalAtlas,normalMapSize,materialNormalLayers} from "../config/materialNormals";

const atlases=new WeakMap<Scene,RawTexture2DArray>();
export function normalAtlas(material:Material) {
  const scene=material.getScene();
  // WebGL1 and devices without enough array layers retain the old bump path.
  if((scene.getEngine().getCaps().texture2DArrayMaxLayerCount??0)<materialNormalLayers.length)return undefined;
  let atlas=atlases.get(scene);
  if(!atlas){
    atlas=RawTexture2DArray.CreateRGBATexture(buildMaterialNormalAtlas(),normalMapSize,normalMapSize,materialNormalLayers.length,scene,true,false,Texture.TRILINEAR_SAMPLINGMODE);
    atlas.name="dawn-linear-normal-height-map";
    atlas.gammaSpace=false;atlas.wrapU=atlas.wrapV=Texture.WRAP_ADDRESSMODE;
    atlas.anisotropicFilteringLevel=4;
    atlases.set(scene,atlas);
  }
  return atlas;
}

/** Height-gradient normal mapping using the actual world surface and sampled
 * UV derivatives. It supports non-uniform instance sizes and rotated limbs;
 * no per-vertex tangent buffer, no displacement geometry, no screen overlay. */
export const materialNormalGLSL=/* glsl */`
  uniform highp sampler2DArray dawnNormalHeightMap;
  vec3 dawnSurfaceSlope(vec2 uv,vec2 du,vec2 dv,float layer){
    vec4 texel=textureGrad(dawnNormalHeightMap,vec3(uv,layer),du,dv);
    vec3 tn=texel.xyz*2.-1.;
    return vec3(-tn.xy/max(tn.z,.45),texel.a);
  }
  vec3 dawnSlopeGradient(vec3 n,vec3 px,vec3 py,vec2 ux,vec2 uy,vec2 slope){
    vec3 r1=cross(py,n),r2=cross(n,px);
    float det=dot(px,r1);
    if(abs(det)<1e-8)return vec3(0.);
    return sign(det)*(r1*dot(slope,ux)+r2*dot(slope,uy))/abs(det);
  }
  vec3 dawnMappedNormal(vec3 n,vec3 gradient,float clampSlope){
    return normalize(n-gradient/max(1.,length(gradient)/clampSlope));
  }
  // Triplanar map: separately transform all three tangent gradients into
  // world space, rather than blending incompatible tangent-space vectors.
  // Normalized weights eliminate dominant-projection seams on cliffs.
  vec3 dawnTriplanarSlope(vec3 n,vec3 p,vec3 px,vec3 py,float layer,float rate){
    vec3 weights=pow(abs(n),vec3(4.));
    weights/=max(.001,weights.x+weights.y+weights.z);
    vec3 s=vec3(0.);
    if(weights.x>.005){
      DawnDomain d=dawnDomain(p.zy);
      vec2 u=d.uv*rate,dx=d.jac*px.zy*rate,dy=d.jac*py.zy*rate;
      s+=dawnSlopeGradient(n,px,py,dx,dy,dawnSurfaceSlope(u,dx,dy,layer).xy)*weights.x;
    }
    if(weights.y>.005){
      DawnDomain d=dawnDomain(p.xz);
      vec2 u=d.uv*rate,dx=d.jac*px.xz*rate,dy=d.jac*py.xz*rate;
      s+=dawnSlopeGradient(n,px,py,dx,dy,dawnSurfaceSlope(u,dx,dy,layer).xy)*weights.y;
    }
    if(weights.z>.005){
      DawnDomain d=dawnDomain(p.xy);
      vec2 u=d.uv*rate,dx=d.jac*px.xy*rate,dy=d.jac*py.xy*rate;
      s+=dawnSlopeGradient(n,px,py,dx,dy,dawnSurfaceSlope(u,dx,dy,layer).xy)*weights.z;
    }
    return s;
  }
`;
