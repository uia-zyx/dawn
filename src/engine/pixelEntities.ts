import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase";
import type { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { entityPixelProfiles } from "../config/entityPixelArt";

/** Pixel-art character/vehicle surface shading on ordinary animated geometry.
 * It is NOT a screen-space pixelation pass. Material cells follow the local
 * body part (including its motion, articulation and damage) and sunlight,
 * roughness, reflections, subsurface and shadow maps remain the PBR pipeline.
 * No extra draw calls or textures. */
export class PixelEntities extends MaterialPluginBase {
  constructor(m:PBRMaterial){super(m,"DawnPixelEntities",112,{},true,true);}
  getClassName(){return "DawnPixelEntities";}
  getAttributes(a:string[]){a.push("dawnPixelPart");}
  getCustomCode(stage:string):Record<string,string>|null{
    if(stage==="vertex")return{
      CUSTOM_VERTEX_DEFINITIONS:`
        attribute vec4 dawnPixelPart;
        varying vec4 dawnPixelLocal;
        varying vec3 dawnPixelLocalNormal;
      `,
      CUSTOM_VERTEX_UPDATE_POSITION:`
        dawnPixelLocal=vec4(positionUpdated*dawnPixelPart.xyz,dawnPixelPart.w);
        #ifdef NORMAL
        dawnPixelLocalNormal=normalUpdated;
        #else
        dawnPixelLocalNormal=vec3(0.,1.,0.);
        #endif
      `,
    };
    if(stage!=="fragment")return null;
    return{
      CUSTOM_FRAGMENT_DEFINITIONS:`
        varying vec4 dawnPixelLocal;
        varying vec3 dawnPixelLocalNormal;
        float dawnPixelHash(vec2 c){
          vec3 q=fract(vec3(c.xyx)*.1031);
          q+=dot(q,q.yzx+33.33);
          return fract((q.x+q.y)*q.z);
        }
      `,
      CUSTOM_FRAGMENT_BEFORE_LIGHTS:`
        // DAWN_ENTITY_PIXEL_ART: stable, deliberately clustered texels.
        float dawnPixelDither=.5;
        float dawnPixelStrength=0.;
        if(dawnPixelLocal.w>.5){
          float vehicle=step(1.5,dawnPixelLocal.w);
          float cellSize=mix(${entityPixelProfiles.human.metres},${entityPixelProfiles.vehicle.metres},vehicle);
          vec3 face=abs(dawnPixelLocalNormal);
          vec2 pos=face.y>=max(face.x,face.z)?dawnPixelLocal.xz:
            face.z>=face.x?dawnPixelLocal.xy:dawnPixelLocal.zy;
          // Rectilinear texels from model-space volume; reduce contrast when
          // individual texels project below one screen pixel to avoid shimmer.
          vec2 grid=pos/cellSize;
          vec2 cell=floor(grid+vec2(.5));
          float resolved=1.-smoothstep(.72,1.52,max(fwidth(grid.x),fwidth(grid.y)));
          float cloth=dawnPixelHash(floor((cell+vec2(1.,3.))/vec2(2.,3.)));
          float panel=dawnPixelHash(floor((cell+vec2(4.,2.))/vec2(2.,2.)));
          float cluster=mix(cloth,panel,vehicle);
          float shade=cluster>.74?1.11:cluster<.23?.84:1.;
          // Painted panels are nearly solid enamel; retain a readable
          // silhouette instead of making every road car look like camouflage.
          shade=mix(shade,1.,vehicle*.58);
          ${this._material.name==="character-skin"?"shade=mix(shade,1.,.55);":""}
          // Sparse alternating texel groups, short vertical stitch marks on
          // clothing, and broad nearly solid enamel panels on cars.
          float small=dawnPixelHash(cell+vec2(9.,19.));
          float detail=mix(.048,.018,vehicle)*(small<.14?-1.:small>.87?1.:0.);
          dawnPixelDither=mod(cell.x+2.*cell.y,4.)*.25;
          dawnPixelStrength=.62+resolved*.25;
          // The instance tint is the authored colour. The old world-position
          // masonry grain would visibly slide across a travelling model.
          #if defined(VERTEXCOLOR) || (defined(INSTANCESCOLOR) && defined(INSTANCES))
          vec3 pigment=vColor.rgb;
          #else
          vec3 pigment=toGammaSpace(surfaceAlbedo);
          #endif
          pigment=clamp(pigment*(mix(1.,shade+detail,resolved)),0.,1.);
          vec3 ramp=floor(pigment*24.+.5)/24.;
          surfaceAlbedo=toLinearSpace(mix(pigment,ramp,.85));
        }
      `,
      CUSTOM_FRAGMENT_BEFORE_FOG:`
        // DAWN_PIXEL_LIT_RAMP: discretize the real lighting's luminance, not
        // a painted key light; coloured lamps and glossy highlights remain.
        if(dawnPixelStrength>.01){
          float luminance=dot(max(vec3(0.),finalColor.rgb),vec3(.2126,.7152,.0722));
          float perceived=sqrt(luminance);
          float band=max(.012,floor(perceived*11.+dawnPixelDither*.48+.26)/11.);
          // Do not clip HDR: brightest actual specular highlights remain soft.
          float ratio=band*band/max(luminance,.0001);
          float strength=dawnPixelStrength*(1.-smoothstep(.95,1.55,perceived));
          finalColor.rgb*=mix(1.,clamp(ratio,.55,1.65),strength);
        }
      `,
    };
  }
}
