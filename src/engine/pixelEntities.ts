import { artDirection } from "../config/artDirection";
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
        varying vec3 dawnPixelSize;
      `,
      CUSTOM_VERTEX_UPDATE_POSITION:`
        dawnPixelLocal=vec4(positionUpdated*dawnPixelPart.xyz,dawnPixelPart.w);
        dawnPixelSize=dawnPixelPart.xyz;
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
        varying vec3 dawnPixelSize;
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
        {
          float vehicle=step(1.5,dawnPixelLocal.w);
          float cellSize=mix(${entityPixelProfiles.human.metres},${entityPixelProfiles.vehicle.metres},vehicle);
          vec3 face=abs(dawnPixelLocalNormal);
          vec2 pos=face.y>=max(face.x,face.z)?dawnPixelLocal.xz:
            face.z>=face.x?dawnPixelLocal.xy:dawnPixelLocal.zy;
          // Rectilinear texels from model-space volume; reduce contrast when
          // individual texels project below one screen pixel to avoid shimmer.
          vec2 grid=pos/cellSize;
          float resolved=1.-smoothstep(.72,1.52,max(fwidth(grid.x),fwidth(grid.y)));
        if(dawnPixelLocal.w>.5){
          vec2 cell=floor(grid+vec2(.5));
          // Broad solid colour is the visual language of a real voxel model.
          // Details (seams, windows, face and clothing) are hand-authored
          // geometry, not procedural camouflage on every exposed surface.
          vec2 halfSize=face.y>=max(face.x,face.z)?dawnPixelSize.xz:
            face.z>=face.x?dawnPixelSize.xy:dawnPixelSize.zy;
          float edge=min(halfSize.x*.5-abs(pos.x),halfSize.y*.5-abs(pos.y));
          float edgeWear=1.-smoothstep(cellSize*.28,cellSize*.80,edge);
          float sparse=dawnPixelHash(cell+vec2(13.,29.));
          float fabricTexel=(sparse>.88?.025:sparse<.12?-.035:0.)*(1.-vehicle);
          float shade=1.+fabricTexel-edgeWear*mix(.055,.027,vehicle);
          ${this._material.name==="character-skin"?"shade=1.;":""}
          dawnPixelDither=mod(cell.x+2.*cell.y,4.)*.25;
          dawnPixelStrength=(mix(.53,.36,vehicle)+resolved*.10)*${artDirection.entityLightBands};
          // The instance tint is the authored colour. The old world-position
          // masonry grain would visibly slide across a travelling model.
          #if defined(VERTEXCOLOR) || (defined(INSTANCESCOLOR) && defined(INSTANCES))
          vec3 pigment=vColor.rgb;
          #else
          vec3 pigment=toGammaSpace(surfaceAlbedo);
          #endif
          pigment=clamp(pigment*(mix(1.,shade,resolved)),0.,1.);
          vec3 ramp=floor(pigment*32.+.5)/32.;
          surfaceAlbedo=toLinearSpace(mix(pigment,ramp,${artDirection.entityPigmentBands}));
        }
        }
      `,
      CUSTOM_FRAGMENT_BEFORE_FOG:`
        // DAWN_PIXEL_LIT_RAMP: discretize the real lighting's luminance, not
        // a painted key light; coloured lamps and glossy highlights remain.
        if(dawnPixelStrength>.01){
          float luminance=dot(max(vec3(0.),finalColor.rgb),vec3(.2126,.7152,.0722));
          float perceived=sqrt(luminance);
          float band=max(.012,floor(perceived*15.+dawnPixelDither*.10+.45)/15.);
          // Do not clip HDR: brightest actual specular highlights remain soft.
          float ratio=band*band/max(luminance,.0001);
          float strength=dawnPixelStrength*(1.-smoothstep(.95,1.55,perceived));
          finalColor.rgb*=mix(1.,clamp(ratio,.55,1.65),strength);
        }
      `,
    };
  }
}
