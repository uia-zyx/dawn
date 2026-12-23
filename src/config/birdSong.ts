import type { AcousticPlace } from "./audioDesign";

export const birdMotifs=["warbler","thrush","reed","finch","corvid"] as const;
export type BirdMotif=typeof birdMotifs[number];
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
const pulse=(v:number,center:number,width:number)=>Math.exp(-(((v-center)/width)**2));
const occupancy:Record<AcousticPlace,number>={city:.18,forest:.96,marsh:.87,shore:.71,open:.56,rock:.2,snow:.045};
/** A dawn chorus, a quieter midday and a smaller evening chorus. */
export function birdActivity(place:AcousticPlace,hour:number,rain:number,storm:number,indoors:boolean,inCar:boolean,danger:number){
  const h=((hour%24)+24)%24;
  const daylight=clamp((h-4.5)/1.4)*clamp((21-h)/1.6);
  const time=daylight*(.24+.76*pulse(h,6.6,1.9)+.53*pulse(h,18.3,1.7));
  return clamp(occupancy[place]*time*(1-clamp(rain)*.88)*(1-clamp(storm)*.96)
    *(indoors?.16:inCar?.38:1)*(1-clamp(danger)*.92));
}
export function birdInterval(activity:number,random:number){
  return 3.8+(1-clamp(activity))*10.5+clamp(random)*3.2;
}
export function birdMotif(place:AcousticPlace,variant:number):BirdMotif{
  const choices:Record<AcousticPlace,readonly BirdMotif[]>={
    forest:["warbler","thrush","finch"],marsh:["reed","warbler","reed"],shore:["reed","finch","corvid"],
    open:["finch","warbler","thrush"],city:["finch","corvid","finch"],rock:["corvid","finch"],snow:["corvid"],
  };
  const opts=choices[place];return opts[(variant>>>0)%opts.length];
}
type Syllable=readonly [start:number,duration:number,from:number,to:number,bend:number,flutter:number,level:number];
const motif:Record<BirdMotif,readonly Syllable[]>={
 warbler:[[.03,.095,2900,4400,780,17,.76],[.19,.12,3900,2600,-250,24,.87],[.36,.055,3200,4100,420,12,.64],[.45,.17,3000,4900,370,19,1],[.70,.12,4600,3200,-720,9,.61]],
 thrush:[[.02,.18,1550,2350,570,6,1],[.27,.15,2100,1800,410,7,.82],[.51,.21,2480,1690,590,10,.88]],
 reed:[[.03,.09,2200,3450,500,31,.74],[.15,.095,2050,3400,570,37,1],[.29,.17,2950,2050,410,45,.85],[.50,.095,2420,3400,220,36,.67]],
 finch:[[.03,.075,3350,2950,480,9,.68],[.14,.075,3550,2900,350,13,.83],[.27,.09,3700,3200,460,17,1],[.41,.2,3300,1900,540,19,.72]],
 corvid:[[.03,.22,720,520,110,28,.8],[.37,.19,690,460,180,35,1]],
};
export const birdBufferRate=24000;
/** Generated once per cached variant, not per frame. Syrinx-like glide, breath and harmonic overtones. */
export function renderBirdPhrase(kind:BirdMotif,variant:number):Float32Array{
  let seed=((variant+1)*19373+birdMotifs.indexOf(kind)*7919)>>>0;
  const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const notes=motif[kind],stretch=.89+rand()*.23,pitch=.91+rand()*.19;
  const last=notes[notes.length-1],len=Math.ceil((last[0]+last[1]+.06)*stretch*birdBufferRate);
  const data=new Float32Array(len);
  let highBreath=0,prevNoise=0;
  for(const [start,duration,from,to,bend,flutter,level] of notes){
    const offset=Math.floor(start*stretch*birdBufferRate),count=Math.min(len-offset,Math.ceil(duration*stretch*birdBufferRate));
    const localPitch=pitch*(.97+rand()*.06),phaseStart=rand()*Math.PI*2;
    let phase=phaseStart;
    for(let i=0;i<count;i++){
      const u=i/Math.max(1,count-1),t=i/birdBufferRate;
      const shape=clamp(u/.16)*clamp((1-u)/.28);
      const envelope=shape*shape*(.83+.17*Math.sin(Math.PI*u))*level;
      const f=localPitch*(from+(to-from)*u+bend*Math.sin(Math.PI*u)+Math.sin(t*flutter*Math.PI*2)*from*.017);
      phase+=Math.PI*2*f/birdBufferRate;
      const noise=rand()*2-1;
      highBreath=.58*highBreath+.42*(noise-prevNoise);prevNoise=noise;
      const rasp=kind==="corvid"?.26:kind==="reed"?.11:.045;
      const fundamental=Math.sin(phase),overtone=Math.sin(phase*2+.24*Math.sin(phase))*(kind==="corvid"?.22:.12);
      const amplitude=.84+.16*Math.sin(t*flutter*Math.PI*2+phaseStart);
      data[offset+i]+=envelope*amplitude*(.55*fundamental+overtone+rasp*highBreath);
    }
  }
  return data;
}
