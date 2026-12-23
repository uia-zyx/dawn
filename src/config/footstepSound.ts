import type {FootSurface} from "./audioDesign";

/** Original procedural material recordings (mono, device independent).
 * Each step has a short heel contact, sole loading, toe scuff and sparse
 * micro-impacts. No repetitive pitched oscillator, samples, or external media. */
export const footSampleRate=32000;
export const footVariantCount=12;
type Profile={duration:number;body:number;grit:number;rustle:number;grains:number;decay:number;cutoff:number;scuff:number;heel:number};
const profiles:Record<FootSurface,Profile>={
 pavement:{duration:.17,body:.68,grit:.40,rustle:.08,grains:5,decay:.020,cutoff:3100,scuff:.30,heel:1},
 floor:{duration:.19,body:.90,grit:.18,rustle:.04,grains:2,decay:.029,cutoff:1550,scuff:.18,heel:.9},
 grass:{duration:.22,body:.33,grit:.20,rustle:.95,grains:12,decay:.037,cutoff:5500,scuff:.78,heel:.64},
 earth:{duration:.21,body:.70,grit:.55,rustle:.33,grains:8,decay:.036,cutoff:2500,scuff:.52,heel:.80},
 gravel:{duration:.24,body:.42,grit:.95,rustle:.49,grains:18,decay:.039,cutoff:5900,scuff:.86,heel:.86},
 mud:{duration:.29,body:.83,grit:.11,rustle:.33,grains:5,decay:.052,cutoff:1050,scuff:.76,heel:.65},
 snow:{duration:.25,body:.41,grit:.64,rustle:.83,grains:22,decay:.04,cutoff:4600,scuff:.72,heel:.57},
 water:{duration:.31,body:.35,grit:.23,rustle:.80,grains:17,decay:.060,cutoff:5100,scuff:.70,heel:.50},
};
const surfaces=Object.keys(profiles);
const exp=Math.exp;
/** Exponential differences via recurrence: the same analytic envelope
 * without Math.exp/Math.cos calls per audio sample. */
function envelope(length:number,at:number,attack:number,decay:number){
 const out=new Float32Array(length),start=Math.max(0,Math.round(at*footSampleRate));
 const d=exp(-1/(decay*footSampleRate)),rise=exp(-1/(attack*footSampleRate))*d;
 let a=1,b=1;
 for(let i=start;i<length;i++){out[i]=a-b;a*=d;b*=rise;}
 return out;
}
export function renderFootstep(surface:FootSurface,index:number):Float32Array{
 const p=profiles[surface],variant=(index>>>0)%footVariantCount;
 let seed=(0x219ab+Math.imul(surfaces.indexOf(surface)+1,1299709)+Math.imul(variant+1,42589))|0;
 const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)|0;return (seed>>>0)/4294967296;};
 const duration=p.duration*(.89+rand()*.21);
 const out=new Float32Array(Math.round(duration*footSampleRate));
 const grain=Array.from({length:p.grains},()=>({
  at:.008+rand()*(duration*.72),gain:.13+rand()*.40,decay:.003+rand()*.014,
  // Gravel and leaves are multiple little impacts, not a steady hiss.
  center:450+rand()*3800
 }));
 const k=(hz:number)=>1-exp(-Math.PI*2*hz/footSampleRate);
 const al=k(105+rand()*70),am=k(650+rand()*260),ah=k(p.cutoff*(.86+rand()*.29));
 const heel=.001+rand()*.004, toe=.045+rand()*.024;
 const heelEnv=envelope(out.length,heel,.003,p.decay),
   toeEnv=envelope(out.length,toe,.009,p.decay*.82),
   soleEnv=envelope(out.length,.006,.007,p.decay*1.35),
   scuffEnv=envelope(out.length,toe,.010,p.decay*1.26);
 const micro=new Float32Array(out.length);
 // Accumulate short crunch resonances once, instead of scanning every
 // grain for every output sample. Recurrences avoid per-sample trig.
 for(const g of grain) {
   const start=Math.round(g.at*footSampleRate),length=Math.min(out.length-start,Math.ceil(g.decay*5*footSampleRate));
   const phase=2*Math.PI*g.center/footSampleRate,co=Math.cos(phase),si=Math.sin(phase);
   const d=exp(-1/(g.decay*footSampleRate)),rise=exp(-1/(.0008*footSampleRate))*d;
   let a=1,b=1,c=1,sn=0;
   for(let j=0;j<length;j++){
     micro[start+j]+=(a-b)*g.gain*c;
     const next=c*co-sn*si;sn=sn*co+c*si;c=next;a*=d;b*=rise;
   }
 }
 let low=0,mid=0,high=0,last=0;
 const weight=.88+rand()*.25;
 for(let i=0;i<out.length;i++){
   const white=rand()*2-1;
   low+=al*(white-low);mid+=am*(white-mid);high+=ah*(white-high);
   const body=heelEnv[i]*p.heel+toeEnv[i]*.46;
   const sole=soleEnv[i],scuff=scuffEnv[i]*p.scuff;
   const contact=2.3*low*body*p.body + (high-low)*p.grit*sole*.65
     +(high-mid)*p.rustle*(sole*.45+scuff*.6)
     +micro[i]*(.65*(high-mid)+.35*(mid-low));
   const raw=contact*weight+(low-last)*body*p.body*.24;
   last=low;
   const tail=Math.min(1,(out.length-1-i)/(footSampleRate*.016));
   // Smooth, bounded broadband peak (no hard clipping).
   const drive=raw*1.3;
   out[i]=drive/(1+Math.abs(drive))*Math.max(0,tail);
 }
 // Consistent but not flattened loudness across variants/materials.
 let peak=0;for(const x of out)peak=Math.max(peak,Math.abs(x));
 const scale=Math.min(1.7,(.70+variant%3*.025)/Math.max(.001,peak));
 for(let i=0;i<out.length;i++)out[i]*=scale;
 return out;
}
export function footPlayback(running:boolean,crouched:boolean,seed:number){
 const r=Math.max(0,Math.min(1,seed));
 return {gain:(crouched?.105:running?.31:.23)*(.87+.26*r),
   rate:(running?1.08:crouched?.92:1)*(.94+.12*r)};
}
