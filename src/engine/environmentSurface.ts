import {canopyFocus,canopyRevealGLSL} from "../config/canopyReveal";
import { materialDomainGLSL } from "../config/materialDomain";
import { artDirection,artDetailGLSL } from "../config/artDirection";
import { normalAtlas, materialNormalGLSL } from "./materialNormals";
import { dawnFogTransmittance } from "./shaderHooks";
import { urbanGroundGLSL, urbanGroundDiffuseGLSL } from "./urbanMaterials";
import { materialGrain, mineralSamplingGLSL } from "./materialGrain";
import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase";
import type { Material } from "@babylonjs/core/Materials/material";
import { sky } from "./skyState";
import type { UniformBuffer } from "@babylonjs/core/Materials/uniformBuffer";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { surfaceDetail } from "./surfacePalette";
import { world } from "./state";
type Kind="earth"|"plant"|"blocks";
const reduced=window.matchMedia("(prefers-reduced-motion: reduce)");
let detail:DynamicTexture|undefined, mineral:DynamicTexture|undefined;
function mineralTexture(material:Material) {
  if(mineral)return mineral;
  const size=256;
  mineral=new DynamicTexture("shared-stone-concrete-asphalt",size,material.getScene(),true,Texture.TRILINEAR_SAMPLINGMODE);
  mineral.wrapU=mineral.wrapV=Texture.WRAP_ADDRESSMODE;
  mineral.anisotropicFilteringLevel=4;
  const ctx=mineral.getContext(),image=ctx.getImageData(0,0,size,size);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const [r,g,b]=materialGrain(x/size,y/size),i=(y*size+x)*4;
    image.data[i]=r;image.data[i+1]=g;image.data[i+2]=b;image.data[i+3]=255;
  }
  ctx.putImageData(image,0,0);mineral.update(false);
  return mineral;
}
function detailTexture(material:Material) {
  if(detail)return detail;
  const size=128;
  detail=new DynamicTexture("shared-environment-detail",size,material.getScene(),true,Texture.TRILINEAR_SAMPLINGMODE);
  detail.wrapU=detail.wrapV=Texture.WRAP_ADDRESSMODE;
  const ctx=detail.getContext(),image=ctx.getImageData(0,0,size,size);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const [r,g,b]=surfaceDetail(x/size,y/size),i=(y*size+x)*4;
    image.data[i]=r;image.data[i+1]=g;image.data[i+2]=b;image.data[i+3]=255;
  }
  ctx.putImageData(image,0,0);detail.update(false);
  return detail;
}
// Native Standard and PBR hooks retain Babylon lighting, shadow, fog and transparency.
export class EnvironmentSurface extends MaterialPluginBase{
  private readonly detailMap:Texture;
  private readonly mineralMap?:Texture;
  private readonly groundNormalMap?:Texture;
  private readonly physical:boolean;
  constructor(material:Material,private readonly kind:Kind,private readonly low=false){
    super(material,"DawnEnvironmentSurface_"+kind,108,{},false,false);
    this.doNotSerialize=true;
    this.physical=material.getClassName()==="PBRMaterial";
    this.detailMap=detailTexture(material);
    if(kind!=="plant")this.mineralMap=mineralTexture(material);
    if(kind==="earth"&&this.physical)this.groundNormalMap=normalAtlas(material);
    this._pluginManager._addPlugin(this);
    this._enable(true);
  }
  getClassName(){return "DawnEnvironmentSurface_"+this.kind;}
  getAttributes(a:string[]){
    if(this.kind!=="blocks")a.push("dawnSurface");
    if(this.kind==="earth"&&this.physical)a.push("dawnWinter");
  }
  getSamplers(a:string[]){a.push("dawnSurfaceDetail");if(this.mineralMap)a.push("dawnMineralMap");if(this.groundNormalMap)a.push("dawnNormalHeightMap");}
  getUniforms(){
    return {ubo:[{name:"dawnSurfaceParams",size:4,type:"vec4"},
      ...(this.kind==="earth"&&this.physical?[{name:"dawnWeatherFrost",size:1,type:"float"}]:[]),
      ...(this.kind==="plant"?[{name:"dawnCanopyFocus",size:4,type:"vec4"}]:[])],
      vertex:"uniform vec4 dawnSurfaceParams;",
      fragment:"uniform vec4 dawnSurfaceParams;"+(this.kind==="earth"&&this.physical?"uniform float dawnWeatherFrost;":"")+(this.kind==="plant"?"uniform vec4 dawnCanopyFocus;":"")};
  }
  bindForSubMesh(b:UniformBuffer){
    const active=world.state==="playing";
    b.updateFloat4("dawnSurfaceParams",active?world.elapsed%4096:0,
      active?world.groundWetness:0,reduced.matches||!active?0:1,this.low?0:1);
    if(this.kind==="earth"&&this.physical)
      b.updateFloat("dawnWeatherFrost",active?sky.snow*Math.max(0,Math.min(1,(2-world.air)/6)):0);
    if(this.kind==="plant")b.updateFloat4("dawnCanopyFocus",canopyFocus.x,canopyFocus.y,canopyFocus.z,active&&canopyFocus.active?1:0);
    b.setTexture("dawnSurfaceDetail",this.detailMap);
    if(this.mineralMap)b.setTexture("dawnMineralMap",this.mineralMap);
    if(this.groundNormalMap)b.setTexture("dawnNormalHeightMap",this.groundNormalMap);
  }
  private diffuse(definitions:string,code:string):Record<string,string>{
    if(!this.physical)return {CUSTOM_FRAGMENT_DEFINITIONS:definitions,CUSTOM_FRAGMENT_UPDATE_DIFFUSE:code};
    // World, plant atlas and instance vertex tints were authored sRGB.
    // Decode after applying those textures, before Babylon BRDF lighting.
    return {...dawnFogTransmittance,CUSTOM_FRAGMENT_DEFINITIONS:definitions,CUSTOM_FRAGMENT_BEFORE_LIGHTS:`
      {
        #ifdef ALBEDO
          // The PBR shader already decoded an albedo texture; preserve that
          // conversion and independently decode the authored vertex tint.
          vec3 nativeAlbedo=surfaceAlbedo;
          #if defined(VERTEXCOLOR) || (defined(INSTANCESCOLOR) && defined(INSTANCES))
            vec3 tint=max(vColor.rgb,vec3(.001));
            nativeAlbedo=(nativeAlbedo/tint)*toLinearSpace(tint);
          #endif
          vec4 baseColor=vec4(toGammaSpace(nativeAlbedo),alpha);
        #else
          vec4 baseColor=vec4(surfaceAlbedo,alpha);
        #endif
        ${code}
        surfaceAlbedo=toLinearSpace(clamp(baseColor.rgb,0.,1.));
      }
    `};
  }
  getCustomCode(stage:string):Record<string,string>|null{
    const tag="// DAWN_SURFACE_"+this.kind+"\n";
    if(stage==="vertex"){
      if(this.kind==="blocks")return null;
      const winter=this.kind==="earth"&&this.physical;
      return {
        CUSTOM_VERTEX_DEFINITIONS:tag+"attribute vec4 dawnSurface; varying vec4 dawnSurfaceV;"+
          (winter?"attribute vec3 dawnWinter; varying vec3 dawnWinterV;":"")+(this.kind==="plant"?"varying float dawnPlantToneV;"+materialDomainGLSL:""),
        CUSTOM_VERTEX_UPDATE_POSITION:this.kind==="plant"?`
          dawnSurfaceV=dawnSurface;
          // Pigment varies over metres, so evaluate it once per vertex in
          // the unbent world-space card, not for every alpha-tested pixel.
          dawnPlantToneV=dawnDomain(positionUpdated.xz).tone;
          // anchored bases and horizontal mats stay on the ground; only
          // standing blades and crown edges move a little with the wind.
          float phase=dawnSurfaceParams.x*1.65+positionUpdated.x*.63+positionUpdated.z*.48;
          float gust=sin(phase)+sin(phase*.47+positionUpdated.z*.22)*.45;
          float bend=dawnSurface.y*dawnSurfaceParams.z*(.08+dawnSurfaceParams.y*.045);
          positionUpdated.x+=gust*bend;
          positionUpdated.z+=cos(phase*.82)*bend*.65;
        `:"dawnSurfaceV=dawnSurface;"+(winter?"dawnWinterV=dawnWinter;":""),
      };
    }
    if(stage!=="fragment")return null;
    const varying=this.kind==="blocks"?"":"varying vec4 dawnSurfaceV;"+(this.kind==="plant"?"varying float dawnPlantToneV;":"");
    const common=tag+"uniform sampler2D dawnSurfaceDetail; "+varying+artDetailGLSL+materialDomainGLSL;
    if(this.kind==="earth"){
      const features=this.physical?`
        varying vec3 dawnWinterV;
        float dawnTerrainRoughness;
        float dawnTerrainAO;
        vec3 dawnGroundNormal(vec3 n,vec3 p,float h){
          vec3 a=dFdx(p),b=dFdy(p);
          vec3 u=cross(b,n),v=cross(n,a);
          float det=dot(a,u);
          vec3 gradient=sign(det)*(dFdx(h)*u+dFdy(h)*v);
          return normalize(max(abs(det),.00001)*n-gradient);
        }
      `:"";
      const code=this.diffuse(common+mineralSamplingGLSL+urbanGroundGLSL+features+(this.groundNormalMap?materialNormalGLSL:""),`
        // The extra vertex mask interpolates across cell edges, preserving
        // asphalt, rock, snow, ash, cut lines and field boundaries.
        vec4 cover=clamp(dawnSurfaceV,0.,1.);
        DawnDomain mappedGround=dawnDomain(vPositionW.xz);
        vec2 point=mappedGround.uv;
        // Uniform derivatives feed the conditional mip-filtered samples.
        vec3 groundPx=dFdx(vPositionW),groundPy=dFdy(vPositionW);
        vec2 groundDX=dFdx(point),groundDY=dFdy(point);
        vec3 grain=texture2D(dawnSurfaceDetail,point*.74).rgb;
        // Stable aperiodic pigment shared with actual grass geometry.
        float dawnMottle=mappedGround.tone;
        float detailVisibility=dawnDetailVisibility(point*.74);
        float blades=(grain.g-.5)*detailVisibility;
        float stone=(grain.b-.5)*detailVisibility;
        float turf=cover.x;
        float sealed=cover.z;
        float rough=cover.y*(1.-sealed);
        float dirt=cover.w;
        // Exposed soil has fine nondirectional mineral grains; keep
        // centimetre detail even where there are no grass cards.
        float soilGrain=0.,soilFines=0.;
        if(dirt>.015){
          soilGrain=textureGrad(dawnMineralMap,dawnRotate(point)*1.37+vec2(.17,.61),dawnRotate(groundDX)*1.37,dawnRotate(groundDY)*1.37).r-.5;
          soilFines=textureGrad(dawnMineralMap,point.yx*2.38+vec2(.63,.19),groundDX.yx*2.38,groundDY.yx*2.38).g-.5;
        }
        float earthTone=1.+(dawnMottle-.5)*(.17*turf+.075*dirt+.05*rough)
          +(blades*.20*turf+(soilGrain*.17+soilFines*.11)*dirt*detailVisibility)*${artDirection.groundDetail};
        if(rough>.015) {
          float rock=dawnRockDetail(vPositionW,normalize(normalW),point,dawnMottle,groundPx,groundPy,groundDX,groundDY);
          // Preserve snow highlights without turning the snow into granite.
          float pale=smoothstep(.57,.84,min(baseColor.r,min(baseColor.g,baseColor.b)));
          earthTone+=rough*rock*mix(1.,.32,pale)*${artDirection.hardSurfaceDetail};
        }
        baseColor.rgb*=earthTone*dawnGrassPigment(dawnMottle,turf);
        // subtle small-scale directional shading of pores, not painted lights
        // or harsh repeated checkerboards.
        baseColor.rgb*=1.-dirt*dawnSurfaceParams.y*.12;
        ${urbanGroundDiffuseGLSL}
        ${this.physical?`
          // DAWN_ASH_SURFACE: archived grass burns select their own matte,
          // granular soot/ash material. Cut geometry inherits the same mask.
          // No huge per-vertex random charcoal colors or diagonal bands.
          float scorch=smoothstep(.06,.89,dawnWinterV.z)*(1.-sealed*.92);
          float soilHeightShade=.5;
          ${this.groundNormalMap?`
          // DAWN_VOLUME_SOIL DAWN_PITTED_EARTH: true height-derived relief, parallax at
          // grazing angles and filtered recess occlusion. Reuse this very
          // sample for albedo AND BRDF normals rather than sampling again.
          vec2 soilUV=dawnRotate(point)*.77;
          vec2 soilDX=dFdx(soilUV),soilDY=dFdy(soilUV);
          float soilWeight=clamp(dirt*(1.-turf*.38),0.,1.);
          vec3 soilSample=vec3(0.,0.,.5);
          float soilFootprint=max(length(soilDX),length(soilDY));
          float soilDetailFade=1.-smoothstep(.035,.12,soilFootprint);
          if(soilWeight>.012&&(dawnSurfaceParams.w>.5||(sealed<=.5&&rough<=.48&&turf<=.45))){
            soilSample=dawnSurfaceSlope(soilUV,soilDX*1.65,soilDY*1.65,3.);
            if(dawnSurfaceParams.w>.5&&soilDetailFade>.01){
              vec3 viewDir=normalize(viewDirectionW);
              float faceView=max(.45,dot(normalize(normalW),viewDir));
              // One extra filtered lookup at most, displacing centimetres;
              // distant footprints naturally revert to the ordinary bump.
              vec2 parallax=dawnRotate(viewDir.xz)/faceView;
              parallax*=clamp((soilSample.z-.78)*.10,-.075,.012)
                *soilDetailFade*soilWeight;
              float limit=max(1.,length(parallax)/.052);
              soilUV+=parallax/limit;
              soilSample=dawnSurfaceSlope(soilUV,soilDX*1.65,soilDY*1.65,3.);
            }
            soilHeightShade=soilSample.z;
            float crevice=smoothstep(.22,.51,soilHeightShade);
            float high=smoothstep(.65,.94,soilHeightShade);
            // Real crevice occlusion sourced from the same relief. Avoid
            // baking a directional sunlight shadow into the material.
            vec3 soilTone=mix(vec3(.62,.57,.51),vec3(1.08,1.045,1.015),crevice)+vec3(.13,.10,.07)*high;
            soilTone=mix(vec3(1.),soilTone,${artDirection.soilCreviceContrast});
            float volume=soilWeight*(.75+.25*soilDetailFade);
            baseColor.rgb*=mix(vec3(1.),soilTone,volume);
          }
          `:""}
          float ashDust=.5;
          if(scorch>.003){
            float ashGrit=textureGrad(dawnMineralMap,dawnRotate(point)*1.92+vec2(.19,.57),dawnRotate(groundDX)*1.92,dawnRotate(groundDY)*1.92).r;
            ashDust=textureGrad(dawnSurfaceDetail,point.yx*1.41+vec2(.73,.11),groundDX.yx*1.41,groundDY.yx*1.41).b;
            float ashPatch=textureGrad(dawnMineralMap,point*.54+vec2(.38,.23),groundDX*.54,groundDY*.54).g;
            // Different scale and rotation for the low-frequency burn
            // deposits: dark charcoal islands among dusty brown soil.
            // Fine ash clumps modulate a small range, never salt-white.
            float broad=textureGrad(dawnSurfaceDetail,dawnRotate(point)*.13+vec2(.31,.67),dawnRotate(groundDX)*.13,dawnRotate(groundDY)*.13).r;
            float deposits=smoothstep(.23,.77,broad*.78+ashPatch*.22);
            vec3 burnt=mix(vec3(.285,.258,.234),vec3(.485,.414,.332),deposits);
            float clumps=smoothstep(.20,.80,ashGrit*.55+ashDust*.45);
            burnt*=.91+clumps*.18;
            float dust=smoothstep(.68,.92,ashDust)*smoothstep(.46,.79,ashPatch)*.19;
            burnt=mix(burnt,vec3(.51,.46,.39),dust);
            float flecks=(1.-smoothstep(.12,.28,ashGrit))*.42;
            burnt=mix(burnt,vec3(.19,.177,.16),flecks);
            burnt*=.86+soilHeightShade*.28;
            baseColor.rgb=mix(baseColor.rgb,burnt,scorch);
          }
          float snowShelf=smoothstep(.34,.80,normalW.y);
          float drift=smoothstep(.22,.74,dawnMottle*.70+grain.r*.30);
          float snow=clamp(snowShelf*(dawnWinterV.x*(.72+drift*.28)
            +dawnWinterV.y*dawnWeatherFrost*drift*.59)*(1.-sealed*.85),0.,1.);
          baseColor.rgb=mix(baseColor.rgb,vec3(.86,.91,.94)*(1.+stone*.09),snow);
          float concrete=smoothstep(.32,.54,cover.y)*(1.-smoothstep(.88,.96,cover.y));
          float roadRough=mix(.82,.67,concrete);
          float roughDry=clamp(.94*dirt+.87*turf+.73*rough+roadRough*sealed,.53,.98);
          float wet=clamp(dawnSurfaceParams.y,0.,1.)*(1.-snow);
          dawnTerrainRoughness=clamp(mix(mix(roughDry,.88+ashDust*.065,scorch)-wet*(.16+.26*sealed)+stone*.09,.91,snow),.23,.99);
          // DAWN_GL_AO: reuse the existing semantic turf and soil height
          // sample. No new texture read, prepass or globally darkened albedo.
          dawnTerrainAO=1.-(turf*.14+dirt*.12*(1.-soilHeightShade))*(1.-snow)*(1.-scorch*.45);
          ${this.groundNormalMap?`
          // DAWN_NORMAL_HEIGHT_TERRAIN: linear mip-filtered normals sampled
          // from semantic height layers. Flat water/snow are not rough rocks.
          vec3 n=normalize(normalW),px=groundPx,py=groundPy;
          // DAWN_ORGANIC_TURF: the actual blade-height map drives diffuse,
          // normal and roughness together; the same lookup supplies all three.
          float detailRate=mix(.79,.53,rough);
          float grassHeightSample=.5;
          float weightGround=max(0.,1.-sealed-rough);
          vec3 gradient=vec3(0.);
          if(dawnSurfaceParams.w<.5){
            // Low preset: single normal sample, chooses dominant material.
            float layer=sealed>.5?(cover.y<.29?1.:2.):rough>.48?0.:turf>.45?4.:3.;
            vec3 face=abs(n);
            vec2 uv=face.y>=max(face.x,face.z)?vPositionW.xz:face.x>face.z?vPositionW.zy:vPositionW.xy;
            vec2 ux=face.y>=max(face.x,face.z)?px.xz:face.x>face.z?px.zy:px.xy;
            vec2 uy=face.y>=max(face.x,face.z)?py.xz:face.x>face.z?py.zy:py.xy;
            DawnDomain dm=dawnDomain(uv);uv=dm.uv*detailRate;ux=dm.jac*ux*detailRate;uy=dm.jac*uy*detailRate;
            if(layer==3.)gradient=dawnSlopeGradient(n,px,py,soilDX,soilDY,soilSample.xy)*1.95*${artDirection.soilNormal};
            else {
              vec3 mapped=dawnSurfaceSlope(uv,ux,uy,layer);
              if(layer==4.)grassHeightSample=mapped.z;
              gradient=dawnSlopeGradient(n,px,py,ux,uy,mapped.xy)*.46*mix(${artDirection.mineralNormal},${artDirection.turfNormal},step(3.5,layer));
            }
          }else{
            if(weightGround>.02){
              vec2 uv=point*.76,ux=mappedGround.jac*px.xz*.76,uy=mappedGround.jac*py.xz*.76;
              float foliage=clamp(turf/max(.001,turf+dirt),0.,1.);
              if(foliage<.98)gradient+=dawnSlopeGradient(n,px,py,soilDX,soilDY,soilSample.xy)
                *weightGround*(1.-foliage)*2.12*${artDirection.soilNormal};
              if(foliage>.02){
                // Rotate this microtexture relative to the visible grass card atlas.
                vec2 patchUV=dawnRotate(uv),patchDX=dawnRotate(ux),patchDY=dawnRotate(uy);
                vec3 patchSample=dawnSurfaceSlope(patchUV,patchDX,patchDY,4.);
                grassHeightSample=patchSample.z;
                gradient+=dawnSlopeGradient(n,px,py,patchDX,patchDY,patchSample.xy)*foliage*weightGround*1.38*${artDirection.turfNormal};
              }
            }
            if(rough>.02)gradient+=dawnTriplanarSlope(n,vPositionW,px,py,0.,.49)*rough*1.12*${artDirection.mineralNormal};
            if(sealed>.02){
              vec2 uv=point*.89,ux=mappedGround.jac*px.xz*.89,uy=mappedGround.jac*py.xz*.89;
              float asphalt=1.-smoothstep(.24,.39,cover.y);
              vec2 slope=vec2(0.);
              if(asphalt>.02)slope+=dawnSurfaceSlope(uv,ux,uy,1.).xy*asphalt;
              if(asphalt<.98)slope+=dawnSurfaceSlope(uv,ux,uy,2.).xy*(1.-asphalt);
              gradient+=dawnSlopeGradient(n,px,py,ux,uy,slope)*sealed*.86*${artDirection.mineralNormal};
            }
          }
          dawnTerrainAO=1.-(turf*(.06+.16*(1.-grassHeightSample))+dirt*.12*(1.-soilHeightShade))*(1.-snow)*(1.-scorch*.45);
          float leafDepth=smoothstep(.22,.63,grassHeightSample);
          float tips=smoothstep(.58,.91,grassHeightSample);
          vec3 vegetationTone=mix(vec3(.85,.87,.80),vec3(1.015,1.025,.99),leafDepth)+vec3(.04,.035,.02)*tips;
          baseColor.rgb*=mix(vec3(1.),vegetationTone,turf*(1.-snow)*(1.-scorch)*.77*${artDirection.foliageDetail});
          dawnTerrainRoughness=clamp(dawnTerrainRoughness+(1.-leafDepth)*turf*.045-tips*turf*.028,.23,.99);
          // Normal strength of snow and paint stays subtle. WetTerrain
          // then flattens puddle normals and adds actual ripple perturbations.
          gradient*= (1.-snow*.78)*(1.-wet*.30)*(1.-scorch*.25)*(1.-sealed*smoothstep(.90,.96,cover.y)*.87);
          normalW=dawnMappedNormal(n,gradient,mix(.36,.64,soilWeight));
          // Keep the unresolved texels from turning into sharp specular
          // shimmer, especially on wet roads at grazing view angles.
          dawnTerrainRoughness=clamp(dawnTerrainRoughness+min(.035,length(gradient)*.045),.23,.99);
          `:`
          float detail=stone*(.009*dirt+.012*turf+.022*rough+.012*sealed)*(1.-snow*.65);
          vec3 reliefNormal=dawnGroundNormal(normalW,vPositionW,detail);
          if(dawnSurfaceParams.w>.5)normalW=reliefNormal;
          `}
        `:""}
      `);
      if(this.physical)code.CUSTOM_FRAGMENT_UPDATE_METALLICROUGHNESS=`
        metallicRoughness=vec2(0.,dawnTerrainRoughness);
      `;
      return code;
    }
    if(this.kind==="plant"){const code=this.diffuse(common+"float dawnPlantRoughness;",`
        float grass=dawnSurfaceV.x;
        float dawnMottle=dawnPlantToneV;
        baseColor.rgb*=dawnGrassPigment(dawnMottle,grass);
        baseColor.rgb*=1.+(dawnMottle-.5)*mix(.045,.15,grass);
        // DAWN_PAINTERLY_MATERIAL: grass roots and terrain share broad pigment variation.
        baseColor.rgb*=1.-dawnSurfaceParams.y*(.08+.05*grass);
        // DAWN_VEGETATION_BRDF: volume normals are stable on both sides.
        // Fine blade ribs bend that normal using the shared atlas pigment;
        // the actual sun, torch and headlight BRDF sees this perturbed normal.
        float cardSurface=step(.5,dawnSurfaceV.w);
        float wet=clamp(dawnSurfaceParams.y,0.,1.);
        float matCover=dawnSurfaceV.z;
        dawnPlantRoughness=clamp(mix(.79,.90,matCover)-wet*mix(.24,.12,matCover),.49,.95);
        #ifdef ALBEDO
        float bladeLuma=dot(albedoTexture.rgb,vec3(.2126,.7152,.0722));
        vec3 bladeDX=dFdx(vPositionW),bladeDY=dFdy(vPositionW);
        float bladeLumaDX=dFdx(bladeLuma),bladeLumaDY=dFdy(bladeLuma);
        #endif
        if(cardSurface>.5) {
          vec3 n=normalize(normalW);
          // The mat's volume normal belongs to the top of the turf even
          // when its UV winding presents the other side of a triangle.
          n.y=abs(n.y);
          n=normalize(n);
          #ifdef ALBEDO
          vec3 r1=cross(bladeDY,n),r2=cross(n,bladeDX);
          float denom=dot(bladeDX,r1);
          // Use pigment relief only at a resolved blade scale. Clamp the
          // gradient to avoid noisy sparkles on distant alpha-cutout edges.
          if(abs(denom)>1.e-6){
            vec3 gradient=sign(denom)*(r1*bladeLumaDX+r2*bladeLumaDY)/max(abs(denom),1.e-6);
            float footprint=max(length(bladeDX),length(bladeDY));
            float resolved=1.-smoothstep(.055,.20,footprint);
            // DAWN_LEAF_MICRORELIEF: retain fine ribs only while resolved;
            // the unresolved slope expands the BRDF lobe instead of glitter.
            float strength=mix(.011,.024,grass)*(1.-wet*.34)*mix(.48,1.,resolved);
            n=normalize(n-gradient*strength/max(1.,length(gradient)*strength/.28));
            dawnPlantRoughness=clamp(dawnPlantRoughness+(.08*(1.-resolved)+.035*(1.-bladeLuma)),.49,.97);
          }
          #endif
          normalW=n;
        }
      `);
      code.CUSTOM_FRAGMENT_BEFORE_FRAGCOLOR=canopyRevealGLSL;
      if(this.physical){
        code.CUSTOM_FRAGMENT_UPDATE_METALLICROUGHNESS=
          "metallicRoughness=vec2(0.,dawnPlantRoughness);";
        // Model the unresolved blade cross-sections as a wrapped diffuse lobe.
        // Adjust the native local-light term, NOT emission/final screen colour:
        // distance, cone and shadow-map occlusion are still Babylon's.
        for(let i=0;i<6;i++)code["CUSTOM_LIGHT"+i+"_COLOR"]=`
          #if defined(SPOTLIGHT${i}) || defined(POINTLIGHT${i})
          {
            float living=max(dawnSurfaceV.x,step(.10,dawnSurfaceV.y))*step(.5,dawnSurfaceV.w);
            vec3 leafToLight=normalize(light${i}.vLightData.xyz-vPositionW+vec3(.00001));
            float incidence=abs(dot(normalW,leafToLight));
            float wrapGain=clamp((.36+.64*incidence)/max(.15,incidence),1.,2.4);
            diffuse${i}.rgb*=mix(1.,wrapGain,living);
          }
          #endif
        `;
      }
      return code;
    }
    return this.diffuse(common+mineralSamplingGLSL,`
        // Animated pixel models supply their own local-space colour ramp.
        // Skip the otherwise discarded three world-space grain reads.
        vec3 norm=abs(normalW);
        // world-space masonry, wood, car and clothing grain; restrained on
        // animated models so skin and costumes keep their intended colours.
        vec2 point=mix(vPositionW.xy,vPositionW.zy,step(norm.z,norm.x));
        point=mix(point,vPositionW.xz,smoothstep(.42,.88,norm.y));
        vec2 blockDX=dFdx(point),blockDY=dFdy(point);
        if(dawnPixelLocal.w<.5){
        DawnDomain mappedBlock=dawnDomain(point);point=mappedBlock.uv;
        blockDX=mappedBlock.jac*blockDX;blockDY=mappedBlock.jac*blockDY;
        vec3 grain=textureGrad(dawnSurfaceDetail,point*.87,blockDX*.87,blockDY*.87).rgb;
        float broad=mappedBlock.tone;
        vec3 materials=textureGrad(dawnMineralMap,dawnRotate(point)*.61,dawnRotate(blockDX)*.61,dawnRotate(blockDY)*.61).rgb;
        float chroma=max(baseColor.r,max(baseColor.g,baseColor.b))-min(baseColor.r,min(baseColor.g,baseColor.b));
        float cement=(1.-smoothstep(.06,.22,chroma))*smoothstep(.14,.37,max(baseColor.r,max(baseColor.g,baseColor.b)));
        float rough=(grain.b-.5)*.06+(broad-.5)*.05+(materials.g-.5)*.22*cement;
        baseColor.rgb*=1.+rough*${artDirection.hardSurfaceDetail}*(1.-smoothstep(.018,.11,max(length(blockDX),length(blockDY))*.87));
        }
      `);
  }
}
