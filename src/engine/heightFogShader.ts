import {cameraHeight,cameraDepth} from "../config/cameraView";
const up=cameraHeight/Math.hypot(cameraHeight,cameraDepth);
const horizontal=cameraDepth/Math.hypot(cameraHeight,cameraDepth);
/** GLSL and WGSL mirror config/heightFog.ts's analytically integrated
 * exponential profile. One horizontal mask lookup, one vertical integral
 * for each of the general/shore layers: no volume texture or raymarch. */
export const heightFogGLSL=/* glsl */`
  // DAWN_HEIGHT_INTEGRAL_FOG
  uniform sampler2D dawnMistShore;
  uniform sampler2D dawnMistCanopy;
  float dawnFogIntegral(float y0,float y1,float base,float scale){
    float lo=min(y0,y1),hi=max(y0,y1),dy=hi-lo,h=max(.1,scale);
    if(dy<.01)return exp(-max((lo+hi)*.5-base,0.)/h);
    float below=max(0.,min(hi,base)-lo);
    float above=max(0.,hi-max(lo,base));
    float tail=exp(-max(0.,lo-base)/h);
    return clamp((below+tail*h*(1.-exp(-above/h)))/dy,0.,1.);
  }
  float dawnFogClear(vec3 p,float depth,vec4 mist,vec4 grid){
    float d=clamp(depth,0.,180.);
    if(mist.y+mist.z<.0005||d<.01)return 1.;
    float end=p.y+d*${up};
    vec2 sampleXZ=p.xz+vec2(0.,${horizontal})*min(3.2,d*.15);
    vec2 uv=(sampleXZ-grid.xy)*grid.z;
    float edge=min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y));
    float shore=textureLod(dawnMistShore,clamp(uv,vec2(0.),vec2(1.)),0.).r*smoothstep(0.,.07,edge);
    float general=mist.y*dawnFogIntegral(p.y,end,mist.x,mist.w);
    float coast=mist.z*shore*dawnFogIntegral(p.y,end,-.08,mist.w*.9);
    // Wide incoherent lobes move slowly over the water. Not screen noise.
    // The local atlas coordinate is shifted by a world-anchored phase to
    // prevent the density changing when the map recentres.
    float broad=sin(p.x*.109+p.z*.083-grid.w*.054)*sin(p.x*.044-p.z*.071+grid.w*.038);
    float ribbons=sin(p.x*.154+p.z*.046+1.6*broad+grid.w*.034);
    // Mottled banks/wisps only along real water; the general weather layer
    // remains even. Warping the ribbon by broad lobes avoids a stripe grid.
    float drift=clamp(.94+.28*broad+.15*ribbons,.65,1.25);
    return exp(-min(6.,d*(general+coast*drift)));
  }
  vec3 dawnFogTint(vec3 haze,vec4 key){
    // Scattering warms in side/backlit golden-hour air and fades at night.
    float phase=.5+.5*key.y;
    // Air droplets scatter the sky broadly. Use a mostly neutral pale lobe
    // rather than copying the low-sun terrain haze into a brown smoke fog.
    float luminance=dot(haze,vec3(.2126,.7152,.0722));
    vec3 neutral=mix(haze,vec3(luminance),.42);
    vec3 scatter=neutral*(1.+key.z*(.12+.16*phase))+
      key.z*(.10+.035*phase)*vec3(.89,.97,1.);
    return clamp(scatter*mix(vec3(1.),vec3(1.09,1.012,.93),key.w),vec3(0.),vec3(.95));
  }
  // DAWN_CANOPY_SHAFTS: sparse single scattering in existing height fog.
  // Three world-space probes trace toward the eye and project onto the canopy
  // shadow footprint along the sun ray. No shaft mesh, overlay or pass.
  vec3 dawnShaftTint(vec3 haze,vec3 p,float depth,vec4 mist,vec4 key,vec4 shaft,vec4 atlas){
    vec3 neutral=dawnFogTint(haze,key);
    if(shaft.z<.002||mist.y+mist.z<.0005||depth<.01)return neutral;
    float shade=0.,weight=0.;
    for(int i=0;i<3;i++){
      float stepD=min(depth,(.36+float(i)*.67)*mist.w);
      vec3 q=p+vec3(0.,${up},${horizontal})*stepD;
      float elevation=max(0.,q.y-mist.x);
      vec2 uv=(q.xz+shaft.xy*min(10.,elevation)-atlas.xy)*atlas.z;
      float edge=min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y));
      vec2 canopy=textureLod(dawnMistCanopy,clamp(uv,vec2(0.),vec2(1.)),0.).gb;
      float heightOver=max(0.,q.y-(atlas.w+canopy.y*64.));
      float layer=exp(-max(0.,q.y-mist.x)/max(.1,mist.w));
      float occlusion=canopy.x*(1.-smoothstep(3.2,8.5,heightOver))*smoothstep(0.,.09,edge);
      shade+=layer*occlusion;weight+=layer;
    }
    float visibility=1.-clamp(shade/max(.01,weight),0.,1.);
    float anisotropy=.32+.68*pow(clamp(.5+.5*key.y,0.,1.),1.8);
    vec3 sunlight=mix(vec3(.16,.18,.19),vec3(.39,.25,.115),key.w);
    vec3 scatter=neutral+shaft.z*anisotropy*sunlight*(visibility-.32);
    scatter-=shaft.z*(1.-visibility)*vec3(.07,.059,.030);
    return clamp(scatter,vec3(0.),vec3(1.15));
  }

`;
export const heightFogWGSL=/* wgsl */`
  // DAWN_HEIGHT_INTEGRAL_FOG
  var dawnMistShoreSampler : sampler;
  var dawnMistShore : texture_2d<f32>;
  var dawnMistCanopySampler : sampler;
  var dawnMistCanopy : texture_2d<f32>;
  fn dawnFogIntegral(y0:f32,y1:f32,base:f32,scale:f32)->f32{
    let lo=min(y0,y1);let hi=max(y0,y1);let dy=hi-lo;let h=max(.1,scale);
    if(dy<.01){return exp(-max((lo+hi)*.5-base,0.)/h);}
    let below=max(0.,min(hi,base)-lo);
    let above=max(0.,hi-max(lo,base));
    let tail=exp(-max(0.,lo-base)/h);
    return clamp((below+tail*h*(1.-exp(-above/h)))/dy,0.,1.);
  }
  fn dawnFogClear(p:vec3f,depth:f32,mist:vec4f,grid:vec4f)->f32{
    let d=clamp(depth,0.,180.);
    if(mist.y+mist.z<.0005||d<.01){return 1.;}
    let end=p.y+d*${up};
    let sampleXZ=p.xz+vec2f(0.,${horizontal})*min(3.2,d*.15);
    let uv=(sampleXZ-grid.xy)*grid.z;
    let edge=min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y));
    let shore=textureSampleLevel(dawnMistShore,dawnMistShoreSampler,clamp(uv,vec2f(0.),vec2f(1.)),0.).r*smoothstep(0.,.07,edge);
    let general=mist.y*dawnFogIntegral(p.y,end,mist.x,mist.w);
    let coast=mist.z*shore*dawnFogIntegral(p.y,end,-.08,mist.w*.9);
    let broad=sin(p.x*.109+p.z*.083-grid.w*.054)*sin(p.x*.044-p.z*.071+grid.w*.038);
    let ribbons=sin(p.x*.154+p.z*.046+1.6*broad+grid.w*.034);
    let drift=clamp(.94+.28*broad+.15*ribbons,.65,1.25);
    return exp(-min(6.,d*(general+coast*drift)));
  }
  fn dawnFogTint(haze:vec3f,key:vec4f)->vec3f{
    let phase=.5+.5*key.y;
    let luminance=dot(haze,vec3f(.2126,.7152,.0722));
    let neutral=mix(haze,vec3f(luminance),.42);
    let scatter=neutral*(1.+key.z*(.12+.16*phase))+
      key.z*(.10+.035*phase)*vec3f(.89,.97,1.);
    return clamp(scatter*mix(vec3f(1.),vec3f(1.09,1.012,.93),key.w),vec3f(0.),vec3f(.95));
  }
  // DAWN_CANOPY_SHAFTS: same three explicitly level-sampled probes.
  fn dawnShaftTint(haze:vec3f,p:vec3f,depth:f32,mist:vec4f,key:vec4f,shaft:vec4f,atlas:vec4f)->vec3f{
    let neutral=dawnFogTint(haze,key);
    if(shaft.z<.002||mist.y+mist.z<.0005||depth<.01){return neutral;}
    var shade=0.;var weight=0.;
    for(var i=0;i<3;i=i+1){
      let stepD=min(depth,(.36+f32(i)*.67)*mist.w);
      let q=p+vec3f(0.,${up},${horizontal})*stepD;
      let alt=max(0.,q.y-mist.x);
      let uv=(q.xz+shaft.xy*min(10.,alt)-atlas.xy)*atlas.z;
      let edge=min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y));
      let canopy=textureSampleLevel(dawnMistCanopy,dawnMistCanopySampler,clamp(uv,vec2f(0.),vec2f(1.)),0.).gb;
      let heightOver=max(0.,q.y-(atlas.w+canopy.y*64.));
      let layer=exp(-max(0.,q.y-mist.x)/max(.1,mist.w));
      let occlusion=canopy.x*(1.-smoothstep(3.2,8.5,heightOver))*smoothstep(0.,.09,edge);
      shade+=layer*occlusion;weight+=layer;
    }
    let visibility=1.-clamp(shade/max(.01,weight),0.,1.);
    let anisotropy=.32+.68*pow(clamp(.5+.5*key.y,0.,1.),1.8);
    let sunlight=mix(vec3f(.16,.18,.19),vec3f(.39,.25,.115),key.w);
    var scatter=neutral+shaft.z*anisotropy*sunlight*(visibility-.32);
    scatter-=shaft.z*(1.-visibility)*vec3f(.07,.059,.030);
    return clamp(scatter,vec3f(0.),vec3f(1.15));
  }

`;
