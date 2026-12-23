/** Continuous world-space material domain shared by terrain, grass, rocks
 * and buildings. Breaks exact tile translation without new textures. */
type V=[number,number];
const fract=(x:number)=>x-Math.floor(x);
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const sm=(x:number)=>x*x*(3-2*x);
const hash=(x:number,z:number):V=>{
 let a=fract(x*.1031),b=fract(z*.1031),c=fract(x*.1031);
 const d=a*(b+33.33)+b*(c+33.33)+c*(a+33.33);
 a+=d;b+=d;c+=d;
 return [fract((a+b)*c),fract((a+c)*b)];
};
function lattice(x:number,z:number):V{
 const i=Math.floor(x),j=Math.floor(z),u=sm(x-i),v=sm(z-j);
 const a=hash(i,j),b=hash(i+1,j),c=hash(i,j+1),d=hash(i+1,j+1);
 return [mix(mix(a[0],b[0],u),mix(c[0],d[0],u),v),mix(mix(a[1],b[1],u),mix(c[1],d[1],u),v)];
}
export const materialDomainProfile={fineRate:1/6.7,broadRate:1/17.3,fineShift:1.75,broadShift:3.0} as const;
export function materialDomain(x:number,z:number){
 const p=materialDomainProfile;
 const f=lattice(x*p.fineRate+13.7,z*p.fineRate-7.3);
 const b=lattice(x*p.broadRate-27.4,z*p.broadRate+39.1);
 return {x:x+(f[0]-.5)*p.fineShift+(b[0]-.5)*p.broadShift,
 z:z+(f[1]-.5)*p.fineShift+(b[1]-.5)*p.broadShift,tone:mix(b[0],f[1],.32)};
}
export const materialDomainGLSL=/* glsl */`
  // DAWN_APERIODIC_SURFACES: coherent world coordinates; no repeated UV
  // translations, no extra sampler and no extra render pass. The Jacobian
  // keeps height gradients coherent with the warped albedo mapping.
  struct DawnDomain {vec2 uv; float tone; mat2 jac;};
  vec2 dawnDomainHash(vec2 q){
    vec3 a=fract(vec3(q.xyx)*.1031);
    a+=dot(a,a.yzx+33.33);
    return fract((a.xx+a.yz)*a.zy);
  }
  vec2 dawnDomainLattice(vec2 q,out mat2 j){
    vec2 i=floor(q),p=fract(q),s=p*p*(3.-2.*p),g=6.*p*(1.-p);
    vec2 a=dawnDomainHash(i),b=dawnDomainHash(i+vec2(1.,0.));
    vec2 c=dawnDomainHash(i+vec2(0.,1.)),d=dawnDomainHash(i+1.);
    j=mat2(mix(b-a,d-c,s.y)*g.x,mix(c-a,d-b,s.x)*g.y);
    return mix(mix(a,b,s.x),mix(c,d,s.x),s.y);
  }
  DawnDomain dawnDomain(vec2 q){
    mat2 fj,bj;
    vec2 f=dawnDomainLattice(q/6.7+vec2(13.7,-7.3),fj);
    vec2 b=dawnDomainLattice(q/17.3+vec2(-27.4,39.1),bj);
    return DawnDomain(q+(f-.5)*1.75+(b-.5)*3.,
      mix(b.x,f.y,.32),mat2(1.)+fj*(1.75/6.7)+bj*(3./17.3));
  }
  vec3 dawnGrassPigment(float tone,float cover){
    return mix(vec3(1.),mix(vec3(.94,1.035,.97),vec3(1.045,1.015,.96),
      smoothstep(.15,.83,tone)),clamp(cover,0.,1.)*.48);
  }
`;
