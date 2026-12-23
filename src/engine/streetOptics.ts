import {PointLight} from "@babylonjs/core/Lights/pointLight";
import type {Effect} from "@babylonjs/core/Materials/effect";
import {ShaderStore} from "@babylonjs/core/Engines/shaderStore";
import "@babylonjs/core/Shaders/ShadersInclude/lightFragment";
import "@babylonjs/core/ShadersWGSL/ShadersInclude/lightFragment";
import {streetOptics} from "../config/streetOptics";

// The pinned Babylon point light's falloff Z/W channels are unused (spot
// lights use them for their cone). Keep the existing point-light slots and
// pass street-only hood/area metadata through that same UBO.
export class LocalPointLight extends PointLight {
  streetHood=false;
  override transferToEffect(effect:Effect,index:string){
    super.transferToEffect(effect,index);
    this._uniformBuffer.updateFloat4("vLightFalloff",this.range,this._inverseSquaredRange,
      this.streetHood?streetOptics.radius:0,this.streetHood?streetOptics.leakage:0,index);
    return this;
  }
}
function patchLightFragment(source:string){
 const marker="#elif defined(POINTLIGHT{X})\n#ifdef LIGHT_FALLOFF_GLTF{X}";
 const start=source.indexOf(marker);
 const end=source.indexOf("#else\npreInfo.attenuation=1.0;",start);
 if(start<0||end<0)throw Error("Dawn: incompatible point light shader include");
 // Runs after the native point-range attenuation, before any diffuse,
 // specular or translucency lobes. Spot, fire, moon and lighthouse unchanged.
 const body=source.slice(start,end);
 const insertion=body.lastIndexOf("#endif");
 if(insertion<0)throw Error("Dawn: incompatible point light falloff");
 const factor=`if(light{X}.vLightFalloff.z>0.) {
 preInfo.attenuation*=preInfo.lightDistanceSquared/max(0.000001,preInfo.lightDistanceSquared+light{X}.vLightFalloff.z*light{X}.vLightFalloff.z);
 preInfo.attenuation*=mix(light{X}.vLightFalloff.w,1.,smoothstep(${streetOptics.lowCos},${streetOptics.fullCos},preInfo.L.y));
 }
`;
 return source.slice(0,start)+body.slice(0,insertion+6)+"\n"+factor+body.slice(insertion+6)+source.slice(end);
}
for(const store of [ShaderStore.IncludesShadersStore,ShaderStore.IncludesShadersStoreWGSL]){
 const source=store.lightFragment;
 if(!source.includes("DawnStreetOptics"))store.lightFragment=patchLightFragment(source).replace(
  "if(light{X}.vLightFalloff.z>0.)", "/* DawnStreetOptics */ if(light{X}.vLightFalloff.z>0.)");
}
