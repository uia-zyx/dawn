import { sample } from "./scenery";

const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const sat=(x:number)=>Math.max(0,Math.min(1,x));
const smooth=(x:number)=>{const t=sat(x);return t*t*(3-2*t);};
const color=(r:number,g:number,b:number)=>Math.round(r)*65536+Math.round(g)*256+Math.round(b);
const palette=(a:number,b:number,t:number)=>color(
  mix((a>>16)&255,(b>>16)&255,t),mix((a>>8)&255,(b>>8)&255,t),mix(a&255,b&255,t),
);
const mod=(n:number,p:number)=>((n%p)+p)%p;
function periodic(seed:number,u:number,v:number,p:number,lane=0){
  const x=u*p,z=v*p, i=Math.floor(x),j=Math.floor(z);
  const a=mod(i,p),b=mod(j,p),c=(a+1)%p,d=(b+1)%p;
  return mix(mix(sample(seed,a,b,lane),sample(seed,c,b,lane),smooth(x-i)),
    mix(sample(seed,a,d,lane),sample(seed,c,d,lane),smooth(x-i)),smooth(z-j));
}

// Grayscale albedo only: no painted-in light direction, so the sun still
// shades the material correctly throughout the day. All frequencies loop.
export function mineralGrain(u:number,v:number){
  const seed=0x5ca381;
  const foundation=periodic(seed,u,v,5);
  const mottles=periodic(seed,u,v,14,1);
  const crystals=periodic(seed,u,v,43,2);
  const pores=periodic(seed,u,v,97,5);
  const s=Math.sin((u*7-v*4+(foundation-.5)*.81+.14*mottles)*Math.PI*2);
  const cleft=smooth((s-.78)/.22);
  const quartz=smooth((crystals-.68)/.31)*(1-cleft);
  return Math.round(Math.max(159,Math.min(255,
    236+17*(foundation-.5)+15*(mottles-.5)+18*(crystals-.5)+20*(pores-.5)
    -16*cleft+19*quartz-12*smooth((.27-pores)/.27))));
}

export function cliffStone(seed:number,x:number,y:number,z:number,up:number,patch:number,snow:boolean){
  const direction=x*.218+z*.134;
  const bedding=y*.41+direction+Math.sin(z*.068)*.65+Math.sin(x*.087)*.7;
  const strata=Math.sin(bedding*3.1)*.52+Math.sin(bedding*7.9)*.26+
    Math.sin(x*.59-y*.27-z*.43)*.17;
  const depth=smooth((strata+.75)/1.5);
  const warmth=sat(.49+patch*.47+.23*Math.sin(x*.059+z*.035));
  const stone=palette(palette(0x515860,0x7b7c77,depth),
    palette(0x645f56,0xa29583,depth),warmth);
  const fissure=sat((strata-.54)*3)*.52;
  const quartz=smooth((.21-Math.abs(strata+.48))/.21)*.28;
  const band=palette(palette(stone,0x43474b,fissure),0xb5aa98,quartz);
  const grain=sample(seed,x,z,211);
  if(!snow)return palette(band,0x758264,smooth((up-.8)/.2)*smooth((patch-.27)/.6)*(.35+grain*.25));
  // Wind strips exposed faces, while flatter pockets collect snow.
  const deposit=smooth((up-.46)/.51+(patch-.22)*.42+strata*.065);
  return palette(band,palette(0xbac8cf,0xe6e8df,.32+grain*.26+patch*.13),deposit);
}

export type StoneKind="meadow"|"scree"|"snow";
type Bank = readonly [number,number,number,number];
export type StoneGeometry={vertices:Bank[];triangles:number[];uvs:number[]};

export function stoneGeometry(seed:number,x:number,z:number,rx:number,rz:number,h:number,kind:StoneKind,lowPower=false):StoneGeometry{
  const roll=(lane:number)=>sample(seed,x,z,513+lane);
  const n=lowPower?5:7,turn=roll(0)*Math.PI*2;
  const form=roll(1);
  const shape=form<.3?.74:form>.67?1.19:.95;
  const shiftX=(roll(2)-.5)*rx*.6,shiftZ=(roll(3)-.5)*rz*.6;
  const warm=roll(4)>.37;
  const vertices:Bank[]=[],triangles:number[]=[],uvs:number[]=[];
  for(let ring=0;ring<3;ring++)for(let i=0;i<n;i++){
    const a=turn+i/n*Math.PI*2+(roll(10+i)-.5)*.21+(ring===2?.18:0);
    const irregular=.85+roll(20+i)*.3;
    const spread=[.72,1,.48][ring]*irregular;
    const y=h*shape*([-0.13,.37,.77][ring]+(roll(50+ring*8+i)-.5)*[.10,.22,.16][ring]);
    const dx=Math.cos(a)*rx*spread+shiftX*ring*.47;
    const dz=Math.sin(a)*rz*spread+shiftZ*ring*.47;
    const salt=roll(88+ring*8+i);
    const slate=palette(warm?0x4d4a44:0x434950,warm?0x9b9380:0x87909a,
      sat(.12+ring*.23+salt*.35));
    const col=kind==="snow"&&ring>0
      ?palette(slate,0xd2d9d9,ring===2?.61+salt*.28:salt>.66?.35:0)
      :kind==="meadow"&&ring>0&&i!==1
        ?palette(slate,0x697958,smooth((salt-.35)/.65)*ring*.27):slate;
    vertices.push([dx,y,dz,col]);
    // Inclined projection keeps near-vertical faces from stretching to a line.
    uvs.push((x+dx+y*.57)/2.3,(z+dz+y*.38)/2.3);
  }
  const cap=3*n;
  vertices.push([shiftX,h*shape*(.93+roll(9)*.09),shiftZ,kind==="snow"?0xe3e9e9:warm?0xa29884:0x919aa0]);
  uvs.push((x+shiftX+h*.51)/2.3,(z+shiftZ+h*.35)/2.3);
  for(let i=0;i<n;i++){
    const next=(i+1)%n;
    for(let j=0;j<2;j++){
      const lo=j*n+i,hi=lo+n,loNext=j*n+next,hiNext=loNext+n;
      triangles.push(lo,loNext,hi,loNext,hiNext,hi);
    }
    triangles.push(2*n+i,2*n+next,cap);
  }
  return {vertices,triangles,uvs};
}
