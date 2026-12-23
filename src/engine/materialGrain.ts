import { sample } from "./scenery";
const seed=0x5ca381;
const fract=(x:number)=>x-Math.floor(x);
const sat=(x:number)=>Math.max(0,Math.min(1,x));
const smooth=(x:number)=>{const a=sat(x);return a*a*(3-2*a);};
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const wrap=(x:number,n:number)=>((x%n)+n)%n;
function noise(u:number,v:number,n:number,lane:number) {
  const x=fract(u)*n,y=fract(v)*n,i=Math.floor(x),j=Math.floor(y);
  const a=wrap(i,n),b=wrap(j,n),c=wrap(i+1,n),d=wrap(j+1,n);
  const h=smooth(x-i),k=smooth(y-j);
  return mix(mix(sample(seed,a,b,lane),sample(seed,c,b,lane),h),
    mix(sample(seed,a,d,lane),sample(seed,c,d,lane),h),k);
}
// Three independent seamless albedo maps, not painted-in shadows. Distort
// the sampling lattice independently at each mineral scale, so mottles and
// grains never line up into squares or long diagonal stripes.
export function materialGrain(u:number,v:number) {
  const dx=(noise(u,v,7,10)-.5)*.11,dz=(noise(u,v,9,11)-.5)*.11;
  const x=u+dx,y=v+dz;
  const broad=noise(x,y,8,13),medium=noise(x+dz,y-dx,23,14);
  const chips=noise(x-dz,y+dx,58,15),grit=noise(u+dx*.44,v+dz*.44,117,16);
  const speck=noise(u,v,101,17), veins=noise(x,y,17,18);
  const mineral=.50+(broad-.5)*.39+(medium-.5)*.50+(chips-.5)*.33+(grit-.5)*.21
    -.19*smooth((.16-veins)/.16)+.17*smooth((chips-.73)/.27);
  const pores=noise(x,y,83,23),cement=noise(x,y,11,24),cast=noise(x,y,37,25);
  const concrete=.52+(cement-.5)*.30+(cast-.5)*.25+(grit-.5)*.11-.32*smooth((.24-pores)/.24)
    +.10*smooth((speck-.80)/.20);
  const binder=noise(x,y,14,31),aggregate=noise(x,y,69,32),fines=noise(u,v,121,33);
  const asphalt=.47+(binder-.5)*.25+(aggregate-.5)*.50+(fines-.5)*.36
    +.20*smooth((aggregate-.70)/.30)-.14*smooth((.23-aggregate)/.23);
  return [mineral,concrete,asphalt].map(x=>Math.round(sat(x)*255)) as [number,number,number];
}
// Select the correct texture with smooth transitions across terrain vertices.
// The concrete floor remains one material; paving adds real joints separately.
export const mineralSamplingGLSL=/* glsl */`
  uniform sampler2D dawnMineralMap;
  vec2 dawnRotate(vec2 p){return mat2(.819,.574,-.574,.819)*p;}
  float dawnRockDetail(vec3 p,vec3 n,vec2 warpedXZ,float tone,vec3 px,vec3 py,vec2 xzDX,vec2 xzDY) {
    vec3 w=pow(abs(n),vec3(3.));
    w/=max(.001,w.x+w.y+w.z);
    // World-space triplanar projections prevent stretched streaks up cliffs;
    // each axis uses a different rotation and phase.
    float a=.5,b=.5,c=.5;
    // Near-horizontal rock needs only one projection and reuses the terrain
    // domain. Tiny triplanar weights need not evaluate another hash/texture.
    if(w.x>.005){DawnDomain d=dawnDomain(p.zy);a=textureGrad(dawnMineralMap,dawnRotate(d.uv)*.49+vec2(.17,.61),dawnRotate(d.jac*px.zy)*.49,dawnRotate(d.jac*py.zy)*.49).r;}
    if(w.y>.005)b=textureGrad(dawnMineralMap,dawnRotate(warpedXZ)*.49+vec2(.29,.11),dawnRotate(xzDX)*.49,dawnRotate(xzDY)*.49).r;
    if(w.z>.005){DawnDomain d=dawnDomain(p.xy);c=textureGrad(dawnMineralMap,dawnRotate(d.uv)*.49+vec2(.63,.39),dawnRotate(d.jac*px.xy)*.49,dawnRotate(d.jac*py.xy)*.49).r;}
    return (dot(vec3(a,b,c),w)-.5)*.55+(tone-.5)*.24;
  }
`;
