import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase";
import type { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import type { UniformBuffer } from "@babylonjs/core/Materials/uniformBuffer";
import { sky } from "../systems/weather";
import { world } from "./state";

const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");

export class WetTerrain extends MaterialPluginBase {
  constructor(material: StandardMaterial) {
    super(material, "DawnWetTerrain", 118, {}, true, true);
    this.doNotSerialize = true;
  }
  getClassName() {
    return "DawnWetTerrain";
  }
  getUniforms() {
    return {
      ubo: [{ name: "dawnWet", size: 4, type: "vec4" }],
      fragment: "uniform vec4 dawnWet;",
    };
  }
  bindForSubMesh(buffer: UniformBuffer) {
    const persistent = (world as typeof world & { groundWetness?: number })
      .groundWetness;
    const wet = world.state === "playing" ? (persistent ?? sky.wetness) : 0;
    const sun = Math.max(0, Math.sin(((world.dayTime - 6) * Math.PI) / 12));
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
      CUSTOM_FRAGMENT_BEFORE_FOG: `
        if(dawnWet.x>.012){
          float flatGround=smoothstep(.71,.97,normalW.y);
          #ifdef VERTEXCOLOR
            vec3 tint=vColor.rgb;
          #else
            vec3 tint=vec3(.34);
          #endif
          float chroma=max(tint.r,max(tint.g,tint.b))-min(tint.r,min(tint.g,tint.b));
          float sealed=1.-smoothstep(.045,.15,chroma);
          float groundWet=flatGround*dawnWet.x;
          vec2 pos=vPositionW.xz;
          vec2 grid=pos*.33+vec2(.11*sin(pos.y*.64),.1*sin(pos.x*.81));
          vec2 cell=floor(grid), rnd=wetSeed(cell);
          vec2 center=vec2(.23)+rnd*.54;
          vec2 q=(fract(grid)-center)*vec2(.70+rnd.y*.16,1.17);
          float edge=length(q)+.025*sin(pos.x*8.6+pos.y*3.1)+.022*sin(pos.y*5.2-pos.x*3.7);
          float size=(.08+.28*dawnWet.x)*(.68+rnd.y*.51);
          float puddle=(1.-smoothstep(size-.066,size,edge))*groundWet*mix(.26,1.,sealed);
          puddle*=smoothstep(.64,.84,rnd.x);
          // Colour of the overcast sky, not a second render of the 3D scene.
          vec3 reflected=mix(vec3(.105,.14,.164),vec3(.47,.51,.525),dawnWet.w);
          float textureBand=sin(pos.x*.48+pos.y*.31+1.6*sin(pos.y*.33));
          float runoff=sin(pos.y*.64-pos.x*.28+.85*sin(pos.x*.41));
          float wetPatch=smoothstep(-.52,.62,textureBand*.59+runoff*.41);
          float sheen=.72+.28*sin(pos.x*.86+pos.y*1.14);
          color.rgb*=1.-groundWet*mix(.09,.17,sealed)*(.55+.55*wetPatch);
          color.rgb=mix(color.rgb,reflected*(.75+.13*sheen),wetPatch*groundWet*sealed*.099);
          color.rgb=mix(color.rgb,max(color.rgb*.70,reflected*.47),puddle*.58);
          if(puddle>.035 && dawnWet.y>.035){
            vec2 spread=pos*2.7;
            vec2 hit=wetSeed(floor(spread));
            float age=fract(dawnWet.z*(1.15+.45*hit.y)+hit.x*4.);
            float radius=.04+age*.40;
            float ripple=1.-smoothstep(.013,.043,abs(length(fract(spread)-mix(vec2(.26),vec2(.74),hit))-radius));
            color.rgb+=reflected*puddle*dawnWet.y*ripple*(1.-age)*.21;
          }
        }
      `,
    };
  }
}
