import type { Habitat } from "./biomes";
import { sample } from "./scenery";
type Ground={edge:number;road:number;h:number;wet:boolean;forest:number;patch:number;surface?:string;campPath?:boolean};
const sat=(n:number)=>Math.max(0,Math.min(1,n));
const smooth=(a:number,b:number,x:number)=>{const t=sat((x-a)/(b-a));return t*t*(3-2*t);};
export function mixSurface(a:number,b:number,t:number) {
  t=sat(t);
  const c=(shift:number)=>Math.round(((a>>shift)&255)*(1-t)+((b>>shift)&255)*t);
  return c(16)*65536+c(8)*256+c(0);
}
export function tintSurface(a:number,gain:number) {
  const c=(shift:number)=>Math.min(255,Math.round(((a>>shift)&255)*Math.max(0,gain)));
  return c(16)*65536+c(8)*256+c(0);
}
// Both the terrain mesh and every grass card use this exact palette and
// coverage. It is continuous in world coordinates, not a random chunk tint.
export function vegetationCover(t:Ground,kind:Habitat,clearance=99) {
  if(kind==="rock"||kind==="snow"||t.edge<=0||t.h>6||t.campPath||(t.surface&&t.surface!=="park"))return 0;
  const shore=smooth(.3,kind==="marsh"?2.2:3.3,t.edge);
  const road=smooth(3.9,6.8,t.road);
  const plots=smooth(.8,4.7,clearance);
  const density=kind==="forest"?.90:kind==="marsh"?.94:t.surface==="park"?.87:kind==="shore"?.34:.80;
  return sat((density+t.patch*.16)*shore*road*plots);
}
export function vegetationPalette(t:Ground,kind:Habitat,cover:number) {
  const dry=smooth(-.52,.62,t.patch);
  const leaf=kind==="marsh"?mixSurface(0x627b4a,0x89925b,dry):
    kind==="forest"?mixSurface(0x536e40,0x788852,dry):
    kind==="shore"?mixSurface(0x7c8950,0x959553,dry):
    mixSurface(0x698447,0x969e61,dry);
  const soil=kind==="marsh"?mixSurface(0x4c5541,0x66614b,dry):
    kind==="forest"?mixSurface(0x544d37,0x756345,dry):
    kind==="shore"?mixSurface(0x856a4c,0xb3a074,dry):
    mixSurface(0x7b6848,0x977d51,dry);
  // A mostly covered ground is a carpet of short blades; root colour is
  // intentionally close to the rendered soil rather than neon on bare dirt.
  const ground=mixSurface(soil,tintSurface(leaf,.84),cover);
  // Atlas pigment averages ~.82 in sRGB. Compensate it explicitly so
  // resolved mat colour converges to the same grass-painted ground when
  // the mesh disappears at its budget/LOD edge, not to a darker island.
  const mat=tintSurface(mixSurface(ground,leaf,.08),1.18);
  const upright=tintSurface(mixSurface(ground,leaf,.30),1.16);
  return {soil,leaf,ground,mat,upright};
}
// Texture channels are periodic. All material classes sample one world-space
// detail resource; no extra shadow/render pass and no per-chunk textures.
function periodic(x:number,y:number,n:number,lane:number) {
  const u=x*n,v=y*n,i=Math.floor(u),j=Math.floor(v),a=smooth(0,1,u-i),b=smooth(0,1,v-j);
  const wrap=(v:number)=>((v%n)+n)%n;
  const n0=sample(0x5d924,wrap(i),wrap(j),lane),n1=sample(0x5d924,wrap(i+1),wrap(j),lane);
  const n2=sample(0x5d924,wrap(i),wrap(j+1),lane),n3=sample(0x5d924,wrap(i+1),wrap(j+1),lane);
  return (n0+(n1-n0)*a)*(1-b)+(n2+(n3-n2)*a)*b;
}
export function surfaceDetail(x:number,y:number) {
  const broad=periodic(x,y,5,21)*.58+periodic(x,y,13,22)*.42;
  const flecks=periodic(x,y,42,23)*.55+periodic(x,y,91,24)*.45;
  const pore=periodic(x,y,67,25);
  // Irregular granular leaves rather than a sine-wave thread repeating diagonally.
  const bend=periodic(x,y,9,26)*.12-.06;
  const threads=periodic(x+bend,y-bend,57,27)*.62+periodic(x-bend*.42,y+bend*.51,79,28)*.38;
  return [Math.round(broad*255),Math.round(sat(flecks*.73+threads*.27)*255),Math.round(pore*255)] as const;
}
export type SurfaceWeights=[number,number,number,number]; // turf, mineral, sealed, exposed earth
export function surfaceWeights(turf=0,mineral=0,sealed=0):SurfaceWeights {
  const a=sat(turf),b=sat(mineral)*(1-a),c=sat(sealed)*(1-a-b);
  return [a,b,c,1-a-b-c];
}
