// The same bounded optical-depth integration on WebGL and native WebGPU.
// A billboard gives each pixel a short ray through a turbulent ellipsoid;
// the integrated density and internal emissive core create apparent depth
// without alpha-stacked cubes, scene ray marching, or geometry per ember.
export const fireVertexGLSL=`precision highp float;
attribute vec3 position; attribute vec2 uv;
uniform mat4 world,worldViewProjection,view;
varying vec2 tex; varying float depth;
void main(){
 tex=uv;depth=length((view*world*vec4(position,1.)).xyz);
 gl_Position=worldViewProjection*vec4(position,1.);
}`;
export const fireFragmentGLSL=`precision highp float;
varying vec2 tex;varying float depth;
uniform float time,style,fogDensity,mistTransmission;
uniform vec3 fogColor;
uniform vec4 spriteParams; // opacity, stable seed, sample count, daylight
uniform vec4 smokeLight; // projected sun, source heat, daylight
float hash(vec2 p){vec3 a=fract(vec3(p.xyx)*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
float field(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
void main(){
 float salt=spriteParams.y,steps=clamp(spriteParams.z,3.,7.);
 vec2 p=tex*2.-1.;float v=tex.y;float a=0.;vec3 c=vec3(0.);
 if(style>.5&&style<1.5){
   float r=length(p),grain=field(tex*13.+salt*23.);
   float hot=smoothstep(.55,.89,field(tex*26.+salt*37.)*.66+grain*.34);
   float glow=(1.-smoothstep(.08,1.,r));
   a=glow*(.24+.52*hot*(.8+.2*sin(time*6.+grain*9.)));
   c=mix(vec3(.33,.073,.014),vec3(1.,.51,.075),hot);
 }else{
   float tau=style<.5?time*3.7:time*.49;
   for(int i=0;i<7;i++){
     if(float(i)>=steps)break;
     float z=-1.+(float(i)+.5)*2./steps;
     float n=field(vec2(p.x*3.3+z*2.2+salt*13.,p.y*4.8-tau+z*1.7));
     float m=field(vec2(p.x*7.7-z*3.1+salt*17.,p.y*7.2-tau*1.43));
     float d=0.;vec3 emission;
     if(style<.5){
       float shift=(n-.5)*.51*v+.10*sin(v*9.-tau+salt*8.);
       float radius=mix(.80,.075,pow(clamp(v,0.,1.),.88))*(.82+.31*n);
       float radial=length(vec2(p.x-shift,z*.82));
       d=(1.-smoothstep(radius*.52,radius+.13,radial))*(.38+.62*m);
       d*=smoothstep(0.,.065,v)*(1.-smoothstep(.75,1.,v));
       float heat=(1.-smoothstep(.04,.62,radial))*(1.-smoothstep(.21,.89,v));
       emission=mix(vec3(.96,.18,.018),vec3(1.,.57,.055),clamp(d*1.3,0.,1.));
       emission=mix(emission,vec3(1.,.99,.74),heat*.93);
     }else{
       vec2 q=p+vec2((n-.5)*.29,.10*(m-.5));
       float radius=length(vec3(q.x,q.y*.91,z*.93));
       d=(1.-smoothstep(.23,1.04,radius))*(.18+.82*smoothstep(.21,.86,n*.72+m*.28));
       // Faux volumetric lighting: sun scatters along the front of the plume;
       // hot smoke is lit from underneath and cools continuously with age.
       vec2 sun=normalize(smokeLight.xy+vec2(.0001));
       float rim=.22+.55*max(0.,dot(normalize(q+vec2(.001)),sun))+.16*(1.-abs(z));
       float light=clamp(smokeLight.w,0.,1.);
       vec3 shade=mix(vec3(.065,.067,.071),vec3(.22,.24,.26),light);
       vec3 lit=mix(vec3(.19,.18,.18),vec3(.60,.62,.65),light);
       emission=mix(shade,lit,clamp(rim+n*.23,0.,1.));
       float warm=smokeLight.z*(1.-smoothstep(-.65,.6,p.y))*(.48+.38*n);
       emission=mix(emission,vec3(.72,.29,.085),warm*(1.-light*.48));
     }
     float opacity=1.-exp(-d*(style<.5?4.8:1.75)/steps);
     c+=(1.-a)*emission*opacity;a+=(1.-a)*opacity;
   }
   c/=max(a,.001);
 }
 float clear=exp(-pow(depth*fogDensity,2.))*mistTransmission;
 a*=spriteParams.x*clear;
 if(a<.012)discard;
 gl_FragColor=vec4(mix(fogColor,c,sqrt(clear)),a);
}`;

export const fireVertexWGSL=`
attribute position : vec3f;
attribute uv : vec2f;
uniform world : mat4x4f;
uniform worldViewProjection : mat4x4f;
uniform view : mat4x4f;
varying tex : vec2f;
varying depth : f32;
@vertex fn main(input : VertexInputs) -> FragmentInputs {
 vertexOutputs.tex=vertexInputs.uv;
 vertexOutputs.depth=length((uniforms.view*uniforms.world*vec4f(vertexInputs.position,1.)).xyz);
 vertexOutputs.position=uniforms.worldViewProjection*vec4f(vertexInputs.position,1.);
}`;
export const fireFragmentWGSL=`
varying tex : vec2f;
varying depth : f32;
uniform time : f32;
uniform style : f32;
uniform fogDensity : f32;
uniform mistTransmission : f32;
uniform fogColor : vec3f;
uniform spriteParams : vec4f;
uniform smokeLight : vec4f;
fn fireHash(p:vec2f)->f32 {var a=fract(vec3f(p.x,p.y,p.x)*.1031);a+=vec3f(dot(a,a.yzx+vec3f(33.33)));return fract((a.x+a.y)*a.z);}
fn field(p:vec2f)->f32 {
 let i=floor(p);var f=fract(p);f=f*f*(vec2f(3.)-2.*f);
 return mix(mix(fireHash(i),fireHash(i+vec2f(1,0)),f.x),mix(fireHash(i+vec2f(0,1)),fireHash(i+vec2f(1.)),f.x),f.y);
}
@fragment fn main(input : FragmentInputs) -> FragmentOutputs {
 let tex=fragmentInputs.tex;let style=uniforms.style;let time=uniforms.time;
 let salt=uniforms.spriteParams.y;let steps=clamp(uniforms.spriteParams.z,3.,7.);
 let p=tex*2.-vec2f(1.);let v=tex.y;var a=0.;var c=vec3f(0.);
 if(style>.5&&style<1.5){
   let r=length(p);let grain=field(tex*13.+vec2f(salt*23.));
   let hot=smoothstep(.55,.89,field(tex*26.+vec2f(salt*37.))*.66+grain*.34);
   let glow=1.-smoothstep(.08,1.,r);
   a=glow*(.24+.52*hot*(.8+.2*sin(time*6.+grain*9.)));
   c=mix(vec3f(.33,.073,.014),vec3f(1.,.51,.075),hot);
 }else{
   let tau=select(time*.49,time*3.7,style<.5);
   for(var i=0;i<7;i=i+1){
     if(f32(i)>=steps){break;}
     let z=-1.+(f32(i)+.5)*2./steps;
     let n=field(vec2f(p.x*3.3+z*2.2+salt*13.,p.y*4.8-tau+z*1.7));
     let m=field(vec2f(p.x*7.7-z*3.1+salt*17.,p.y*7.2-tau*1.43));
     var d=0.;var emission=vec3f(0.);
     if(style<.5){
       let shift=(n-.5)*.51*v+.10*sin(v*9.-tau+salt*8.);
       let radius=mix(.80,.075,pow(clamp(v,0.,1.),.88))*(.82+.31*n);
       let radial=length(vec2f(p.x-shift,z*.82));
       d=(1.-smoothstep(radius*.52,radius+.13,radial))*(.38+.62*m);
       d*=smoothstep(0.,.065,v)*(1.-smoothstep(.75,1.,v));
       let heat=(1.-smoothstep(.04,.62,radial))*(1.-smoothstep(.21,.89,v));
       emission=mix(vec3f(.96,.18,.018),vec3f(1.,.57,.055),clamp(d*1.3,0.,1.));
       emission=mix(emission,vec3f(1.,.99,.74),heat*.93);
     }else{
       let q=p+vec2f((n-.5)*.29,.10*(m-.5));
       let radius=length(vec3f(q.x,q.y*.91,z*.93));
       d=(1.-smoothstep(.23,1.04,radius))*(.18+.82*smoothstep(.21,.86,n*.72+m*.28));
       let sun=normalize(uniforms.smokeLight.xy+vec2f(.0001));
       let rim=.22+.55*max(0.,dot(normalize(q+vec2f(.001)),sun))+.16*(1.-abs(z));
       let light=clamp(uniforms.smokeLight.w,0.,1.);
       let shade=mix(vec3f(.065,.067,.071),vec3f(.22,.24,.26),light);
       let lit=mix(vec3f(.19,.18,.18),vec3f(.60,.62,.65),light);
       emission=mix(shade,lit,clamp(rim+n*.23,0.,1.));
       let warm=uniforms.smokeLight.z*(1.-smoothstep(-.65,.6,p.y))*(.48+.38*n);
       emission=mix(emission,vec3f(.72,.29,.085),warm*(1.-light*.48));
     }
     let opacity=1.-exp(-d*select(1.75,4.8,style<.5)/steps);
     c+=(1.-a)*emission*opacity;a+=(1.-a)*opacity;
   }
   c/=max(a,.001);
 }
 let clear=exp(-pow(fragmentInputs.depth*uniforms.fogDensity,2.))*uniforms.mistTransmission;
 a*=uniforms.spriteParams.x*clear;
 if(a<.012){discard;}
 fragmentOutputs.color=vec4f(mix(uniforms.fogColor,c,sqrt(clear)),a);
}`;
