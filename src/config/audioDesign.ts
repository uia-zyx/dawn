/** Original procedural score and acoustic profiles, independent of the audio device. */
export type AcousticPlace="city"|"forest"|"marsh"|"shore"|"rock"|"snow"|"open";
export type FootSurface="pavement"|"floor"|"grass"|"earth"|"gravel"|"mud"|"snow"|"water";
export type MusicMood="peace"|"wander"|"danger"|"shelter";
const clamp=(x:number)=>Math.min(1,Math.max(0,x));
export function acousticMix(place:AcousticPlace,rain:number,storm:number,night:boolean,indoors:boolean,car:boolean){
  rain=clamp(rain);storm=clamp(storm);
  const outside=indoors?.16:car?.48:1;
  return {wind:outside*(.17+(place==="rock"||place==="snow"?.30:.10)+storm*.48),
    rain:rain*(indoors?.31:car?.56:.78), water:outside*(place==="shore"?.58:place==="marsh"?.18:0),
    nature:outside*(place==="city"?.14:place==="forest"||place==="marsh"?.68:.39)*(1-rain*.8)*(night?.68:1),
    city:place==="city"?outside*.30:0, cutoff:indoors?750:car?1250:5600};
}
export function audioThreat(distance:number,shot:number,health:number){
  return clamp(Math.max(0,1-distance/18)*.88+clamp(shot)*.35+Math.max(0,30-health)/100);
}
export function musicMood(peace:boolean,inside:boolean,threat:number,already:MusicMood):MusicMood{
  if(peace)return "peace";
  if(threat>(already==="danger"?.28:.49))return "danger";
  return inside?"shelter":"wander";
}
export const score={
  peace:{bpm:86,chords:[[48,55,59,64],[45,52,55,60],[41,48,52,57],[43,50,53,59]],melody:[72,76,79,76,74,72,69,67]},
  wander:{bpm:64,chords:[[45,52,57,60],[41,48,52,57],[48,55,59,64],[43,50,53,58]],melody:[69,72,76,74,67,65,64,62]},
  danger:{bpm:104,chords:[[38,45,50,53],[34,41,46,53],[39,46,51,54],[37,44,49,52]],melody:[62,65,61,62,58,60,55,57]},
  shelter:{bpm:62,chords:[[45,52,60,64],[48,55,59,64],[41,48,57,60],[43,50,55,62]],melody:[72,69,67,64,65,67,69,64]},
} as const;
export const midi=(n:number)=>440*Math.pow(2,(n-69)/12);
export function strideDistance(running:boolean,crouched:boolean,water:boolean){
  return water?1.18:crouched?.87:running?1.83:1.53;
}
export function distanceGain(distance:number,range:number){return clamp(1-distance/range)**2;}
export function selectFootSurface(g:{edge:number;road:number;surface?:string;campPath?:boolean;cover?:number;water?:boolean;bridge?:"floor"|"pavement"},kind:AcousticPlace,indoors:boolean,mud:number):FootSurface{
  if(indoors)return "floor";
  if(g.water??(g.edge<-.1))return "water";
  if(g.bridge)return g.bridge;
  if(kind==="snow")return "snow";
  if(mud>.35||kind==="marsh")return "mud";
  if(g.surface&&g.surface!=="park"&&g.surface!=="parkPath")return "pavement";
  if(g.road<3.1)return "pavement";
  if(g.campPath||g.cover!==undefined&&g.cover<.22&&kind!=="rock"&&kind!=="shore")return "earth";
  return g.road<6||kind==="rock"||kind==="shore"?"gravel":"grass";
}
export const footProfiles:Record<FootSurface,readonly [number,number,number,number]>={
  pavement:[850,120,.12,.43],floor:[400,115,.10,.46],grass:[1850,90,.16,.29],
  earth:[950,82,.15,.37],gravel:[2200,115,.17,.48],mud:[360,65,.21,.53],snow:[3100,90,.18,.30],water:[1000,70,.26,.45],
};

export type AudioBus="effects"|"ambience"|"music";
/** Voice cap reserves transient room for player feedback during a dense scene. */
export const voiceLimits={effects:24,ambience:7,music:13,total:44} as const;
export function admitVoice(bus:AudioBus,active:Record<AudioBus,number>){
 return active[bus]<voiceLimits[bus]&&active.effects+active.ambience+active.music<voiceLimits.total;
}
type FootLayer={frequency:number;duration:number;gain:number;filter:"lowpass"|"bandpass"|"highpass"};
/** Two-band footsteps: weighted body contact plus recognisable surface detail.
 * All values are normalized WebAudio envelopes for fictional gameplay. */
const surfaceDetail:Record<FootSurface,readonly [number,number,number,FootLayer["filter"]]>={
 pavement:[2400,.085,.23,"bandpass"],floor:[930,.075,.22,"bandpass"],
 grass:[3650,.14,.34,"highpass"],earth:[1800,.13,.32,"bandpass"],gravel:[3900,.14,.44,"bandpass"],
 mud:[840,.23,.43,"lowpass"],snow:[4190,.16,.30,"bandpass"],water:[2600,.24,.44,"bandpass"],
};
export function footLayers(place:FootSurface,running:boolean,crouched:boolean,seed:number){
 const [hz,thump,duration,loudness]=footProfiles[place], [detail,tail,ratio,filter]=surfaceDetail[place],s=clamp(seed);
 const gain=loudness*(running?1.18:crouched?.36:1)*(.87+s*.22);
 return {thump:thump*(.91+s*.18),body:{frequency:hz*(.87+s*.26),duration,gain:gain*.83,
   filter:place==="grass"||place==="snow"?"highpass":"lowpass"} as FootLayer,
   detail:{frequency:detail*(.89+s*.22),duration:tail,gain:gain*ratio,filter} as FootLayer,
   heel:gain*.19};
}
/** Sound changes continuously with speed, moisture, material, engine health,
 * bogging and wheel slip. No gameplay physics are changed by these envelopes. */
export function vehicleAcoustic(speed:number,wetness:number,mud:number,rough:boolean,braking:boolean,health:number,bog:number,engine:boolean){
 speed=Math.max(0,Math.min(45,Math.abs(speed)));wetness=clamp(wetness);mud=clamp(mud);health=clamp(health);bog=clamp(bog);
 const roll=clamp(speed/13),load=clamp(bog*.74+mud*.5+(braking?.16:0));
 const rpm=38+speed*3.6+load*34;
 return {rpm,engine:engine?( .11+roll*.10+load*.065):0,bass:engine?.07+load*.035:0,
  tyre:roll*(rough?.18:.12)*(1+wetness*.28),tyreFrequency:rough?690+wetness*260:420+wetness*680,
  gravel:rough?roll*(1-wetness*.68)*.12:0,slip:roll*(braking?.14:0)+bog*roll*.07,
  rattle:engine?clamp(1-health)*(.04+roll*.08+load*.04):0};
}
