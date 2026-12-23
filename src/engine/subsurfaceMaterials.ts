import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { Material } from "@babylonjs/core/Materials/material";
import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import type { Scene } from "@babylonjs/core/scene";
import "@babylonjs/core/Shaders/pbr.vertex";
import "@babylonjs/core/Shaders/pbr.fragment";
import "@babylonjs/core/Shaders/subSurfaceScattering.fragment";
import "@babylonjs/core/Rendering/prePassRendererSceneComponent";
import "@babylonjs/core/Rendering/subSurfaceSceneComponent";
import { foliageThicknessPixels, transmissionProfiles } from "../config/subsurfaceProfiles";

class SkinPalette extends MaterialPluginBase {
  constructor(m:PBRMaterial){super(m,"DawnSkinPalette",109,{},true,true);}
  getClassName(){return "DawnSkinPalette";}
  getCustomCode(stage:string){
    return stage==="fragment"?{CUSTOM_FRAGMENT_BEFORE_LIGHTS:`
      // DAWN_PBR_SKIN: the character palette is authored in sRGB.
      surfaceAlbedo=toLinearSpace(surfaceAlbedo);
    `}:null;
  }
}
export function subsurfaceMaterial(scene:Scene,kind:keyof typeof transmissionProfiles,low:boolean,screenSpace=false,foliageMap?:Texture){
  const skin=kind==="skin",profile=transmissionProfiles[kind];
  const m=new PBRMaterial(skin?"character-skin":"plants-cutout",scene);
  m.albedoColor=Color3.White();
  m.metallic=0;
  m.roughness=skin?.67:.84;
  m.directIntensity=skin?.94:1.04;
  m.environmentIntensity=skin?.56:.70;
  m.specularIntensity=skin?.50:.19;
  m.maxSimultaneousLights=low?4:6;
  m.usePhysicalLightFalloff=false;
  m.transparencyMode=skin?Material.MATERIAL_OPAQUE:Material.MATERIAL_ALPHATEST;
  m.backFaceCulling=skin;
  // Cards encode a volume normal rather than the normal of their flat
  // triangles. Flipping that authored normal on a back face turns the
  // illuminated side of a tuft away from a torch. SSS handles leaf backs.
  m.twoSidedLighting=false;
  const s=m.subSurface;
  // Babylon 8 defaults to glTF packing (G thickness/A transmission).
  // Dawn's map intentionally stores native packing R thickness/B mask.
  s.useGltfStyleTextures=false;
  s.isTranslucencyEnabled=true;
  // Diffusion in the BRDF itself, with no screen-space prepass or blur.
  s.isScatteringEnabled=false;
  s.useAlbedoToTintTranslucency=true;
  s.minimumThickness=skin?0:profile.min;
  s.maximumThickness=profile.max;
  s.translucencyIntensity=low?profile.low:profile.intensity;
  s.translucencyColor=new Color3(...profile.color);
  s.diffusionDistance=new Color3(...profile.distance);
  if(skin){
    new SkinPalette(m);
    // Explicit High only: don't incur a multi-render-target prepass during
    // automatic/low/medium rendering and don't attempt it without WebGL2 MRT.
    const engine=scene.getEngine();
    const caps=engine.getCaps();
    if(screenSpace&&caps.drawBuffersExtension&&(caps.maxDrawBuffers??0)>=4 &&
      ("webGLVersion" in engine ? Number(engine.webGLVersion)>=2 : false) &&
      scene.enableSubSurfaceForPrePass()){
      s.scatteringDiffusionProfile=new Color3(.028,.012,.006);
      s.isScatteringEnabled=true;
    }
  }
  else{
    const map=foliageMap??RawTexture.CreateRGBATexture(foliageThicknessPixels(),16,1,scene,
      false,false,Texture.NEAREST_SAMPLINGMODE);
    map.name="foliage-thickness-and-transmission";
    map.gammaSpace=false;
    map.wrapU=map.wrapV=Texture.CLAMP_ADDRESSMODE;
    s.thicknessTexture=map;
    s.useMaskFromThicknessTexture=true;
    m.emissiveColor.set(.008,.010,.005);
  }
  return m;
}
