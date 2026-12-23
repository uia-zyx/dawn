import {heightFogWGSL} from "./heightFogShader";
/** Native WebGPU ShaderMaterial sources. Babylon adds IO structures and the
 * uniform buffer; the WGSL bodies use no runtime GLSL transpilation. */
export const waterVertexWGSL=`
attribute position : vec3f;
attribute uv : vec2f;
uniform worldViewProjection : mat4x4f;
uniform view : mat4x4f;
varying eyeDistance : vec3f;
varying p : vec2f;
varying depth : f32;
varying marsh : f32;
@vertex fn main(input : VertexInputs) -> FragmentInputs {
 vertexOutputs.p=vertexInputs.position.xz;
 vertexOutputs.depth=vertexInputs.uv.x;
 vertexOutputs.marsh=vertexInputs.uv.y;
 vertexOutputs.eyeDistance=(uniforms.view*vec4f(vertexInputs.position,1.)).xyz;
 vertexOutputs.position=uniforms.worldViewProjection*vec4f(vertexInputs.position,1.);
}
`;
export const waterFragmentWGSL=`
varying p : vec2f;
varying depth : f32;
varying marsh : f32;
varying eyeDistance : vec3f;
uniform time : f32;
uniform light : f32;
uniform rain : f32;
uniform sunset : f32;
uniform swim : f32;
uniform fogDensity : f32;
uniform sunElevation : f32;
uniform fogColor : vec3f;
uniform dawnMistProfile : vec4f;
uniform dawnMistGrid : vec4f;
uniform dawnMistKey : vec4f;
uniform dawnMistShaft : vec4f;
uniform dawnMistCanopyGrid : vec4f;
${heightFogWGSL}
uniform actor : vec2f;
uniform sunRay : vec2f;
fn dawnHash(p:vec2f)->f32 {var a=fract(vec3f(p.x,p.y,p.x)*.1031);a+=vec3f(dot(a,a.yzx+vec3f(33.33)));return fract((a.x+a.y)*a.z);}
fn field(x:vec2f)->f32 {
 let i=floor(x);var u=fract(x);u=u*u*(vec2f(3.)-2.*u);
 return mix(mix(dawnHash(i),dawnHash(i+vec2f(1,0)),u.x),mix(dawnHash(i+vec2f(0,1)),dawnHash(i+vec2f(1.)),u.x),u.y);
}
fn waveBand(q:vec2f,footprint:f32,frequency:f32)->f32 {
 let visible=1.-smoothstep(.21,.62,footprint*frequency);
 return mix(.5,field(q),visible);
}
fn waves(x:vec2f,t:f32,footprint:f32)->f32 {
 let a=mat2x2f(.92,.39,-.39,.92)*x*vec2f(.65,1.42);
 let b=mat2x2f(.76,-.65,.65,.76)*x*vec2f(1.7,.91);
 return waveBand(a+vec2f(-t*.31,t*.13),footprint,1.42)*.55
       +waveBand(b+vec2f(t*.23,-t*.18),footprint,1.7)*.30
       +waveBand(x*3.6+vec2f(-t*.51,-t*.22),footprint,3.6)*.15;
}
@fragment fn main(input : FragmentInputs) -> FragmentOutputs {
 // DAWN_WATER_DERIVATIVES + DAWN_WATER_TRANSMISSION
 let p=fragmentInputs.p;let depth=fragmentInputs.depth;let marsh=fragmentInputs.marsh;
 let t=uniforms.time;let rain=uniforms.rain;let sunset=uniforms.sunset;
 let dx=dpdx(p);let dy=dpdy(p);let footprint=max(length(dx),length(dy));
 let r=waves(p,t,footprint);
 let drx=dpdx(r);let dry=dpdy(r);let det=dx.x*dy.y-dx.y*dy.x;
 var slope=vec2f(0.);if(abs(det)>1e-8){slope=vec2f(drx*dy.y-dry*dx.y,dx.x*dry-dy.x*drx)/det*.045;}
 slope*=.83+.28*rain;
 if(depth<.0){discard;}
 let d=distance(uniforms.actor,p);
 let resolvedRing=1.-smoothstep(.14,.36,footprint);
 let swimmer=uniforms.swim*sin(d*10.-t*5.)*exp(-d*.79)*resolvedRing;
 let fromViewer=p-uniforms.actor;
 slope+=fromViewer/max(.03,d)*swimmer*.035;
 if(rain>.02){
   let site=p*2.7;let seed=dawnHash(floor(site));let hit=vec2f(.27)+vec2f(seed,fract(seed*11.37))*.46;
   let age=fract(t*(1.15+.45*seed)+seed*4.);
   let delta=fract(site)-hit;
   let radial=max(.001,length(delta));let ring=radial-(.045+.39*age);
   slope+=delta/radial*rain*.085*(1.-age)*exp(-abs(ring)*28.)*sin(ring*62.)*resolvedRing;
 }
 slope=clamp(slope,vec2f(-.24),vec2f(.24));
 let normal=normalize(vec3f(-slope.x,1.,-slope.y));
 let viewDir=vec3f(0.,.739,.674);
 let cosView=clamp(dot(normal,viewDir),.18,1.);
 let reflectedFace=smoothstep(.35,.69,.5+(r-.5)*1.9+dot(slope,uniforms.sunRay)*1.3);
 let surfaceCoverage=smoothstep(.08,.72,depth);
 let fresnel=clamp(.035+.965*pow(1.-cosView,5.)+surfaceCoverage*(.025+.15*reflectedFace),0.,.35);
 let cloud=field(p*.075+slope*.4+vec2f(t*.008));
 var sky=mix(vec3f(.29,.50,.66),vec3f(.90,.58,.32),sunset);
 sky=mix(sky,vec3f(.44,.55,.60),rain*.55);
 sky*=.86+cloud*.20;
 let optical=clamp(depth/cosView,0.,4.)*(.92+marsh*1.25+rain*.34);
 let transmitted=exp(-optical);
 let scatterWeight=(1.-fresnel)*(1.-transmitted);
 var scatter=mix(vec3f(.075,.37,.38),vec3f(.027,.16,.21),smoothstep(.15,1.7,depth));
 scatter=mix(scatter,vec3f(.16,.259,.15),marsh*.72);
 var alpha=fresnel+scatterWeight;
 var premult=sky*fresnel+scatter*scatterWeight;
 let sunElevation=uniforms.sunElevation;
 let horiz=sqrt(max(0.,1.-sunElevation*sunElevation));
 let sunDirection=vec3f(uniforms.sunRay.x*horiz,sunElevation,uniforms.sunRay.y*horiz);
 let halfVector=normalize(sunDirection+viewDir);
 let glint=pow(max(0.,dot(normal,halfVector)),mix(26.,12.,clamp(rain+footprint*.65,0.,1.)));
 let softRibbon=smoothstep(.60,.95,reflectedFace)*surfaceCoverage;
 let reflectedLight=(.10+.28*sunset)*(glint*.72+softRibbon*.48)*(1.-rain*.65)*(1.-marsh*.65);
 premult+=mix(vec3f(.48,.66,.82),vec3f(1.,.72,.38),sunset)*reflectedLight;
 alpha=clamp(alpha+reflectedLight*.30,0.,.99);
 let foam=(1.-smoothstep(.07,.22,depth))*smoothstep(.035,.085,depth)
   *smoothstep(.58,.88,r)*(.055+rain*.14)*(1.-marsh*.65);
 premult=mix(premult,vec3f(.72,.80,.76),foam);alpha=alpha+(1.-alpha)*foam;
 let c=clamp(premult/max(alpha,.001),vec3f(0.),vec3f(1.35));
 let fogDistance=length(fragmentInputs.eyeDistance)*uniforms.fogDensity;
 let clear=exp(-fogDistance*fogDistance);
 let mist=dawnFogClear(vec3f(p.x,-.08,p.y),abs(fragmentInputs.eyeDistance.z),uniforms.dawnMistProfile,uniforms.dawnMistGrid);
 let shaded=mix(uniforms.fogColor,c*uniforms.light,clear);
 let edgeCoverage=smoothstep(.002,.085,depth);
 fragmentOutputs.color=vec4f(mix(dawnShaftTint(uniforms.fogColor,vec3f(p.x,-.08,p.y),abs(fragmentInputs.eyeDistance.z),uniforms.dawnMistProfile,uniforms.dawnMistKey,uniforms.dawnMistShaft,uniforms.dawnMistCanopyGrid),shaded,mist),alpha*edgeCoverage);
}

`;
export const rainVertexWGSL=`
attribute position : vec3f;
attribute uv : vec2f;
attribute color : vec4f;
uniform viewProjection : mat4x4f;
uniform nearPlayer : vec4f;
uniform shower : vec4f;
uniform shelter : vec4f;
uniform pixel : vec3f;
varying ribbon : vec3f;
@vertex fn main(input : VertexInputs) -> FragmentInputs {
 let t=uniforms.shower.x;let wind=uniforms.shower.y;let uv=vertexInputs.uv;let color=vertexInputs.color;
 let q=vertexInputs.position.xz+vec2f(uniforms.pixel.z,t*1.35)-uniforms.nearPlayer.xz+vec2f(26.);
 let xz=uniforms.nearPlayer.xz+q-52.*floor(q/52.)-vec2f(26.);
 let y=uniforms.nearPlayer.y+fract(color.y-t*(.82+.41*color.x))*21.-2.;
 let center=vec3f(xz.x,y,xz.y);let trail=vec3f(-wind*.072,.85+color.x*1.12,-.12);
 let a=uniforms.viewProjection*vec4f(center,1.);let b=uniforms.viewProjection*vec4f(center+trail,1.);
 let direction=(b.xy/b.w-a.xy/a.w)/uniforms.pixel.xy;
 let across=vec2f(direction.y,-direction.x)/max(.001,length(direction));
 var clip=mix(a,b,uv.y);
 let shift=across*uniforms.pixel.xy*uv.x*clip.w*(.76+color.z*.28);
 clip=vec4f(clip.xy+shift,clip.zw);
 let covered=uniforms.shelter.w*select(0.,1.,max(abs(xz.x-uniforms.shelter.x),abs(xz.y-uniforms.shelter.y))<uniforms.shelter.z);
 let wrapping=smoothstep(-1.9,-.15,y-uniforms.nearPlayer.y)*(1.-smoothstep(15.,18.7,y-uniforms.nearPlayer.y));
 let enabled=step(color.w,uniforms.shower.z)*(1.-covered)*wrapping;
 vertexOutputs.ribbon=vec3f(uv,enabled*(.58+.42*color.z));
 vertexOutputs.position=clip;
}
`;
export const rainFragmentWGSL=`
uniform nearPlayer : vec4f;
uniform shower : vec4f;
varying ribbon : vec3f;
@fragment fn main(input : FragmentInputs) -> FragmentOutputs {
 let ribbon=fragmentInputs.ribbon;
 let width=mix(.91,.67,ribbon.y);let edge=1.-smoothstep(.32,width,abs(ribbon.x));
 let alpha=edge*(1.-ribbon.y*.78)*smoothstep(0.,.05,ribbon.y)*ribbon.z*uniforms.shower.w;
 if(alpha<.011){discard;}
 let cold=vec3f(.46,.60,.71);let silver=vec3f(.80,.88,.94);
 fragmentOutputs.color=vec4f(mix(cold,silver,uniforms.nearPlayer.w),alpha);
}
`;
