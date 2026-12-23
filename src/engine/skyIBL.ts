import { RawCubeTexture } from "@babylonjs/core/Materials/Textures/rawCubeTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { Constants } from "@babylonjs/core/Engines/constants";
import type { Scene } from "@babylonjs/core/scene";
import "@babylonjs/core/Engines/Extensions/engine.rawTexture";
import "@babylonjs/core/Materials/Textures/baseTexture.polynomial";
import { CubeMapToSphericalPolynomialTools } from "@babylonjs/core/Misc/HighDynamicRange/cubemapToSphericalPolynomial";
import {skyFaces} from "../config/skyRadiance";
import {hourDistance} from "../config/valleyLight";

let cube:RawCubeTexture|undefined,lastHour=-100,lastCloud=-100;
const size=32;
export function updateSkyEnvironment(scene:Scene,hour:number,cloud:number) {
  // A bounded 24 KiB reflection/irradiance source, not a skybox or panorama.
  // Refresh only when the time/weather changes visibly. Spherical harmonics
  // are integrated from the same CPU radiance data, avoiding GPU readbacks.
  if(cube&&hourDistance(hour,lastHour)<.30&&Math.abs(cloud-lastCloud)<.10)return cube;
  const [right,left,up,down,front,back]=skyFaces(size,hour,cloud);
  const faces=[right,left,up,down,front,back];
  if(!cube){
    cube=new RawCubeTexture(scene,faces,size,Constants.TEXTUREFORMAT_RGBA,
      Constants.TEXTURETYPE_UNSIGNED_BYTE,true,false,Texture.TRILINEAR_SAMPLINGMODE);
    cube.name="dawn-procedural-sky-ibl";
    cube.gammaSpace=false;
    cube.coordinatesMode=Texture.CUBIC_MODE;
    cube.lodGenerationScale=.8;
    cube.lodGenerationOffset=0;
    scene.environmentTexture=cube;
  }else cube.update(faces,Constants.TEXTUREFORMAT_RGBA,Constants.TEXTURETYPE_UNSIGNED_BYTE,false);
  cube.sphericalPolynomial=CubeMapToSphericalPolynomialTools.ConvertCubeMapToSphericalPolynomial({
    size,right,left,up,down,front,back,format:Constants.TEXTUREFORMAT_RGBA,
    type:Constants.TEXTURETYPE_UNSIGNED_BYTE,gammaSpace:false,
  });
  lastHour=hour;lastCloud=cloud;
  return cube;
}
