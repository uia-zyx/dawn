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
uniform fogColor : vec3f;
uniform dawnMistProfile : vec4f;
uniform dawnMistGrid : vec4f;
uniform dawnMistKey : vec4f;
${heightFogWGSL}
uniform actor : vec2f;
uniform sunRay : vec2f;
fn dawnHash(p:vec2f)->f32 {var a=fract(vec3f(p.x,p.y,p.x)*.1031);a+=vec3f(dot(a,a.yzx+vec3f(33.33)));return fract((a.x+a.y)*a.z);}
fn field(x:vec2f)->f32 {
 let i=floor(x);var u=fract(x);u=u*u*(vec2f(3.)-2.*u);
 return mix(mix(dawnHash(i),dawnHash(i+vec2f(1,0)),u.x),mix(dawnHash(i+vec2f(0,1)),dawnHash(i+vec2f(1.)),u.x),u.y);
}
fn waves(x:vec2f,t:f32)->f32 {
 let q=x*vec2f(.8,2.4);
 return field(q+vec2f(-t*.4,t*.16))*.53+field(q*2.7+vec2f(t*.45))*.26+field(q*6.4-vec2f(t*.75))*.14+field(q*13.+vec2f(t))*.07;
}
@fragment fn main(input : FragmentInputs) -> FragmentOutputs {
 let p=fragmentInputs.p;let depth=fragmentInputs.depth;let marsh=fragmentInputs.marsh;
 let t=uniforms.time;let rain=uniforms.rain;let sunset=uniforms.sunset;
 let r=waves(p,t);let dx=dpdx(p);let dy=dpdy(p);let drx=dpdx(r);let dry=dpdy(r);let det=dx.x*dy.y-dx.y*dy.x;
 var slope=vec2f(0.);if(abs(det)>1e-8){slope=vec2f(drx*dy.y-dry*dx.y,dx.x*dry-dy.x*drx)/det*.05;}
 slope=clamp(slope,vec2f(-.45),vec2f(.45));
 if(depth<.12){discard;}
 let d=distance(uniforms.actor,p);let rip=uniforms.swim*sin(d*15.-t*6.)*exp(-d*.79);
 var n=slope.y*5.+slope.x*2.+rip;
 if(rain>.02){
   let site=p*2.7;let seed=dawnHash(floor(site));let hit=vec2f(.27)+vec2f(seed,fract(seed*11.37))*.46;
   let age=fract(t*(1.15+.45*seed)+seed*4.);let ring=distance(fract(site),hit)-(.045+.39*age);
   n+=rain*.26*(1.-age)*exp(-abs(ring)*46.)*sin(ring*126.);
 }
 let shallow=1.-smoothstep(-.2,4.7,depth+.3*n);
 var c=mix(vec3f(.025,.105,.165),vec3f(.22,.40,.34),shallow);
 c=mix(c,vec3f(.155,.24,.13),marsh*.75);
 let clouds=field(p*.11+slope*1.1+vec2f(t*.009));let sky=mix(vec3f(.25,.43,.58),vec3f(.97,.49,.21),sunset);
 let reflection=clamp(.17+.37*clouds+.27*n,0.07,.79)*(1.-marsh*.52);
 c=mix(c,sky,reflection);
 let glitter=smoothstep(.28,.92,n)*(.35+.5*clouds);
 c+=mix(vec3f(.48,.65,.76),vec3f(1.,.71,.36),sunset)*glitter*(1.-marsh*.8)*(1.-rain*.42);
 let fromViewer=p-uniforms.actor;let line=abs(fromViewer.x*uniforms.sunRay.y-fromViewer.y*uniforms.sunRay.x);
 let waterLane=1.-smoothstep(.8,2.4+d*.17,line);let forward=dot(fromViewer,uniforms.sunRay);
 let gold=sunset*waterLane*smoothstep(-3.,4.,forward)*(1.-rain*.74)*(1.-marsh*.8);
 c+=vec3f(.72,.31,.095)*gold*smoothstep(.04,.44,n+.20*clouds);
 let breaker=(1.-smoothstep(.13,.60,depth+.24*n))*smoothstep(.39,.76,r+.12*n)*(1.-marsh*.6);
 c+=vec3f(.40,.48,.43)*breaker;
 let fogDistance=length(fragmentInputs.eyeDistance)*select(0.,uniforms.fogDensity+.003+.004*smoothstep(0.,12.,depth),uniforms.fogDensity>0.);
 let clear=exp(-fogDistance*fogDistance);
 let mist=dawnFogClear(vec3f(p.x,-.08,p.y),abs(fragmentInputs.eyeDistance.z),uniforms.dawnMistProfile,uniforms.dawnMistGrid);
 let shaded=mix(uniforms.fogColor,c*uniforms.light,clear);
 fragmentOutputs.color=vec4f(mix(dawnFogTint(uniforms.fogColor,uniforms.dawnMistKey),shaded,mist),1.);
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
