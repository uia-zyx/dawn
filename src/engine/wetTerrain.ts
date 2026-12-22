import { dawnBeforeFog } from "./shaderHooks";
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
      CUSTOM_FRAGMENT_BEFORE_FOG: dawnBeforeFog(`
        if(dawnWet.x>.012||dawnWetSky.w>.015){
          float flatGround=smoothstep(.71,.97,normalW.y);
          #ifdef VERTEXCOLOR
            vec3 tint=vColor.rgb;
          #else
            vec3 tint=vec3(.34);
          #endif
          // Read the actual material mask, rather than treating gray granite
          // and snow as asphalt. Moving clouds still affect the real light.
          float sealed=clamp(dawnSurfaceV.z,0.,1.);
          float pale=smoothstep(.57,.84,min(tint.r,min(tint.g,tint.b)))*(1.-sealed);
          float frost=dawnWetSky.w*smoothstep(dawnWetLight.w,dawnWetLight.w+2.,vPositionW.y)*
            smoothstep(.47,.87,normalW.y);
          float groundWet=flatGround*dawnWet.x*(1.-max(pale,frost)*.85);
          vec2 pos=vPositionW.xz;
          vec2 grid=mat2(.866,.5,-.5,.866)*pos*.33+vec2(.11*sin(pos.y*.64),.1*sin(pos.x*.81));
          vec2 cell=floor(grid), rnd=wetSeed(cell);
          vec2 center=vec2(.23)+rnd*.54;
          vec2 q=(fract(grid)-center)*vec2(.70+rnd.y*.16,1.17);
          float edge=length(q)+.025*sin(pos.x*8.6+pos.y*3.1)+.022*sin(pos.y*5.2-pos.x*3.7);
          float size=(.08+.28*dawnWet.x)*(.68+rnd.y*.51);
          float puddle=(1.-smoothstep(size-.066,size,edge))*groundWet*mix(.26,1.,sealed);
          puddle*=smoothstep(.64,.84,rnd.x);
          // Physically motivated sky/environment sheen without an expensive
          // second scene render. Fresnel and the true sun direction supply
          // directional glints, and the sky colour changes with local weather.
          vec3 normalView=normalize(normalW);
          float grazing=pow(1.-clamp(dot(normalView,viewDirectionW),0.,1.),4.);
          vec3 reflected=mix(vec3(.07,.10,.14),dawnWetSky.rgb*.78,.18+.82*dawnWet.w);
          #ifdef PBR
            reflected=toLinearSpace(reflected);
          #endif
          float alignment=max(0.,dot(normalView,normalize(dawnWetLight.xyz+viewDirectionW)));
          float sunlightGlint=pow(alignment,24.)*dawnWet.w*(1.-dawnWet.y*.82);

          float textureBand=sin(pos.x*.48+pos.y*.31+1.6*sin(pos.y*.33));
          float runoff=sin(pos.y*.64-pos.x*.28+.85*sin(pos.x*.41));
          float wetPatch=smoothstep(-.52,.62,textureBand*.59+runoff*.41);
          float sheen=.72+.28*sin(pos.x*.86+pos.y*1.14);
          color.rgb*=1.-groundWet*mix(.09,.17,sealed)*(.55+.55*wetPatch);
          color.rgb=mix(color.rgb,reflected*(.68+.21*sheen),wetPatch*groundWet*sealed*(.10+.17*grazing));
          color.rgb=mix(color.rgb,max(color.rgb*.70,reflected*(.53+.22*grazing)),puddle*.66);
          #ifndef PBR
          color.rgb+=vec3(.85,.76,.58)*sunlightGlint*groundWet*(sealed*.16+puddle*.23);
          #endif
          #ifndef PBR
          if(frost>.015){
            float dust=smoothstep(.12,.77,wetPatch* .65+.35*rnd.y);
            vec3 snowy=mix(vec3(.17,.21,.25),vec3(.74,.80,.83),dawnWet.w);
            color.rgb=mix(color.rgb,snowy,frost*dust*mix(.36,.58,sealed));
          }
          #endif
          if(puddle>.035 && dawnWet.y>.035){
            vec2 spread=pos*2.7;
            vec2 hit=wetSeed(floor(spread));
            float age=fract(dawnWet.z*(1.15+.45*hit.y)+hit.x*4.);
            float radius=.04+age*.40;
            float ripple=1.-smoothstep(.013,.043,abs(length(fract(spread)-mix(vec2(.26),vec2(.74),hit))-radius));
            color.rgb+=reflected*puddle*dawnWet.y*ripple*(1.-age)*.21;
          }
        }
      `),
    };
  }
}
