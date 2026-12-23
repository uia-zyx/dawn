import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase";
import type { Material } from "@babylonjs/core/Materials/material";
import type { UniformBuffer } from "@babylonjs/core/Materials/uniformBuffer";
import { sky } from "./skyState";
import { world } from "./state";
import { sunlightDirection } from "../config/valleyLight";
import { terrain } from "./region";

let cachedSnowline=1e5,cacheTime=-Infinity;
const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");

export class WetTerrain extends MaterialPluginBase {
  constructor(material: Material) {
    super(material, "DawnWetTerrain", 118, {}, true, true);
    this.doNotSerialize = true;
  }
  getClassName() {
    return "DawnWetTerrain";
  }
  getUniforms() {
    return {
      ubo: [{ name: "dawnWet", size: 4, type: "vec4" },
        {name:"dawnWetSky",size:4,type:"vec4"},
        {name:"dawnWetLight",size:4,type:"vec4"}],
      fragment: "uniform vec4 dawnWet; uniform vec4 dawnWetSky; uniform vec4 dawnWetLight;",
    };
  }
  bindForSubMesh(buffer: UniformBuffer) {
    const persistent = (world as typeof world & { groundWetness?: number })
      .groundWetness;
    const wet = world.state === "playing" ? (persistent ?? sky.wetness) : 0;
    const sun = Math.max(0, Math.sin(((world.dayTime - 6) * Math.PI) / 12));
    const snow=world.state==="playing"?sky.snow:0;
    if(cacheTime!==world.elapsed){
      cacheTime=world.elapsed;
      cachedSnowline=snow>.01?Math.min(1e5,terrain(world.player.x,world.player.z).snowline):1e5;
    }
    const ray=sunlightDirection(world.dayTime);
    buffer.updateFloat4("dawnWetSky",sky.rgb[0],sky.rgb[1],sky.rgb[2],snow);
    buffer.updateFloat4("dawnWetLight",-ray.x,-ray.y,-ray.z,cachedSnowline);
    buffer.updateFloat4(
      "dawnWet",
      wet,
      sky.rain,
      reduce.matches ? 0 : world.elapsed,
      sun,
    );
  }
  getCustomCode(shaderType: string) {
    if (shaderType !== "fragment") return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
        vec2 wetSeed(vec2 p) {
          vec3 q=fract(vec3(p.x,p.y,p.x)*vec3(.1031,.103,.0973));
          q+=dot(q,q.yzx+33.33);
          return fract((q.xx+q.yz)*q.zy);
        }
      `,
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: `
        // DAWN_NATIVE_WET_BRDF: absorption, puddle roughness and normal
        // change the inputs of Babylon's real PBR BRDF, not the output colour.
        vec2 wetDX=dFdx(vPositionW.xz),wetDY=dFdy(vPositionW.xz);
        if(dawnWet.x>.012){
          float sealed=clamp(dawnSurfaceV.z,0.,1.);
          float flatGround=smoothstep(.70,.96,normalW.y);
          float snowCover=clamp(dawnWinterV.x+dawnWinterV.y*dawnWeatherFrost,0.,1.);
          float wet=flatGround*dawnWet.x*(1.-snowCover);
          vec2 pos=vPositionW.xz;
          vec2 grid=mat2(.866,.5,-.5,.866)*pos*.33+vec2(.11*sin(pos.y*.64),.1*sin(pos.x*.81));
          vec2 rnd=wetSeed(floor(grid));
          vec2 q=(fract(grid)-(vec2(.23)+rnd*.54))*vec2(.70+rnd.y*.16,1.17);
          float edge=length(q)+.025*sin(pos.x*8.6+pos.y*3.1)+.022*sin(pos.y*5.2-pos.x*3.7);
          float size=(.08+.28*dawnWet.x)*(.68+rnd.y*.51);
          float puddle=(1.-smoothstep(size-.066,size,edge))*wet*mix(.19,1.,sealed);
          puddle*=smoothstep(.52,.78,rnd.x);
          // DAWN_WET_ISOTROPIC: wet absorption follows irregular pore
          // texture instead of two global sinusoids stretching from shore
          // to shore in obvious diagonal bands. Preserve shadow detail.
          float moisture=.62*textureGrad(dawnMineralMap,dawnRotate(pos)*.32+vec2(.12,.69),dawnRotate(wetDX)*.32,dawnRotate(wetDY)*.32).g
            +.38*textureGrad(dawnSurfaceDetail,pos.yx*.88+vec2(.73,.27),wetDX.yx*.88,wetDY.yx*.88).r;
          float film=smoothstep(.22,.78,moisture)*wet;
          surfaceAlbedo*=1.-wet*.055-film*mix(.10,.17,sealed)-puddle*.12;
          dawnTerrainRoughness=clamp(mix(dawnTerrainRoughness,.10,puddle*.95)-film*sealed*.13,.09,.99);
          // Water flattens microrelief, with small expanding rain ripples.
          vec3 waterNormal=vec3(0.,1.,0.);
          if(dawnWet.y>.03&&puddle>.02){
            vec2 spread=pos*2.7;
            vec2 hit=wetSeed(floor(spread));
            vec2 delta=fract(spread)-mix(vec2(.26),vec2(.74),hit);
            float r=length(delta);
            float age=fract(dawnWet.z*(1.15+.45*hit.y)+hit.x*4.);
            float phase=(r-(.045+age*.40))*105.;
            float a=sin(phase)*exp(-abs(r-(.045+age*.40))*35.)*(1.-age)*dawnWet.y*.075;
            waterNormal=normalize(vec3(a*delta.x/max(.025,r),1.,a*delta.y/max(.025,r)));
          }
          normalW=normalize(mix(normalW,waterNormal,puddle*.84));
        }
      `,
    };
  }
}
