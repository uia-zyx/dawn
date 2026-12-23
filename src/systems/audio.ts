import { world } from "../engine/state";
import {admitVoice,type AudioBus,type FootSurface,midi,score,type MusicMood} from "../config/audioDesign";

import {footSampleRate,footVariantCount,footPlayback} from "../config/footstepSound";
import {bakedFootstep} from "../config/footstepBank";
import {birdBufferRate,renderBirdPhrase,type BirdMotif} from "../config/birdSong";

type Bus=AudioBus;
type Loop={gain:GainNode;filter:BiquadFilterNode;pan:StereoPannerNode;osc?:OscillatorNode};
type Mixer={audio:AudioContext;master:GainNode;effects:GainNode;ambience:GainNode;music:GainNode;
  output:AudioNode;noise:AudioBuffer;birdBuffers:Map<string,AudioBuffer>;footBuffers:Map<string,AudioBuffer>;loops:Record<string,Loop>;mood?:MusicMood;step:number;nextBeat:number;muted?:boolean;active?:boolean;mode?:string;voices:Record<Bus,number>};
let mix:Mixer|undefined;
const clamp=(x:number,min=0,max=1)=>Math.max(min,Math.min(max,x));
function ramp(param:AudioParam,value:number,t:number,seconds=.11){param.cancelScheduledValues(t);param.setTargetAtTime(value,t,seconds);}
function getMixer():Mixer|undefined{
  const audio=world.audio;
  if(!audio||audio.state==="closed")return;
  if(mix?.audio===audio)return mix;
  const master=audio.createGain(),effects=audio.createGain(),ambience=audio.createGain(),music=audio.createGain();
  const compressor=audio.createDynamicsCompressor();
  compressor.threshold.value=-17;compressor.knee.value=24;compressor.ratio.value=4;compressor.attack.value=.008;compressor.release.value=.24;
  master.gain.value=world.muted?0:.78;
  effects.gain.value=.78;ambience.gain.value=.55;music.gain.value=.30;
  for(const bus of [effects,ambience,music])bus.connect(master);
  master.connect(compressor);compressor.connect(audio.destination);
  // One shared four-second procedural noise bed; all transients use offsets/envelopes.
  const length=audio.sampleRate*4,buffer=audio.createBuffer(1,length,audio.sampleRate),data=buffer.getChannelData(0);
  let seed=12727;
  for(let i=0;i<length;i++){seed=(Math.imul(seed,1664525)+1013904223)|0;data[i]=((seed>>>0)/2147483648-1)*.84;}
  // Smooth the loop seam.
  for(let i=0;i<128;i++){const f=i/128;data[i]*=f;data[length-i-1]*=f;}
  return mix={audio,master,effects,ambience,music,output:compressor,noise:buffer,birdBuffers:new Map<string,AudioBuffer>(),footBuffers:new Map<string,AudioBuffer>(),loops:{},step:0,nextBeat:0,voices:{effects:0,ambience:0,music:0}};
}
export function syncAudio(state:string){
  const m=getMixer();if(!m)return;
  const active=state==="playing"||state==="reading",t=m.audio.currentTime;
  if(m.muted!==world.muted){m.muted=world.muted;ramp(m.master.gain,world.muted?0:.78,t,.035);}
  if(m.mode!==state){
    m.mode=state;m.active=active;
    if(!active){for(const loop of Object.values(m.loops))ramp(loop.gain.gain,0,t,.18);m.nextBeat=0;}
    ramp(m.ambience.gain,active?.55:0,t,.22);
    ramp(m.music.gain,active?.30:state==="film"?.48:0,t,.25);
  }
}
function reserveVoice(m:Mixer,bus:Bus){
 if(!admitVoice(bus,m.voices))return false;m.voices[bus]++;return true;
}
function releaseVoice(m:Mixer,bus:Bus){m.voices[bus]=Math.max(0,m.voices[bus]-1);}
function connect(node:AudioNode,m:Mixer,bus:Bus,pan=0){
  if(Math.abs(pan)<.015){node.connect(m[bus]);return;}
  const stereo=m.audio.createStereoPanner();stereo.pan.value=clamp(pan,-1,1);
  node.connect(stereo);stereo.connect(m[bus]);return stereo;
}
export function tone(freq:number,duration:number,volume=.08,type:OscillatorType="sine",
  end=freq,bus:Bus="effects",pan=0,start?:number,attack=.012){
  const m=getMixer();if(!m||m.audio.state!=="running"||world.muted||volume<=0||!reserveVoice(m,bus))return;
  const a=m.audio,t=Math.max(a.currentTime,start??a.currentTime),osc=a.createOscillator(),gain=a.createGain();
  const stop=t+Math.max(.035,duration);
  osc.type=type;osc.frequency.setValueAtTime(Math.max(20,freq),t);
  if(end!==freq)osc.frequency.exponentialRampToValueAtTime(Math.max(20,end),stop);
  gain.gain.setValueAtTime(.0001,t);gain.gain.linearRampToValueAtTime(volume,Math.min(stop-.005,t+attack));
  gain.gain.exponentialRampToValueAtTime(.0001,stop);
  osc.connect(gain);const stereo=connect(gain,m,bus,pan);
  osc.start(t);osc.stop(stop+.015);osc.onended=()=>{osc.disconnect();gain.disconnect();stereo?.disconnect();releaseVoice(m,bus);};
}
export function sound(freq:number,duration:number,volume=.08,type:OscillatorType="square"){
  // Mechanical signals retain their pitch but avoid the harsh original square beep.
  tone(freq,duration,volume*.75,type==="square"?"triangle":type,Math.max(18,freq*.47));
  if(type==="square")filteredNoise(Math.min(duration,.07),volume*.10,1300,"bandpass",0);
}
export function filteredNoise(duration:number,volume:number,hz:number,kind:BiquadFilterType="lowpass",pan=0,bus:Bus="effects",attack=.008){
  const m=getMixer();if(!m||m.audio.state!=="running"||world.muted||volume<=0||!reserveVoice(m,bus))return;
  const a=m.audio,t=a.currentTime,src=a.createBufferSource(),filter=a.createBiquadFilter(),gain=a.createGain();
  src.buffer=m.noise;filter.type=kind;filter.frequency.value=clamp(hz,40,12000);filter.Q.value=kind==="bandpass"?.66:.5;
  gain.gain.setValueAtTime(.0001,t);gain.gain.linearRampToValueAtTime(volume,t+Math.min(duration*.35,attack));
  gain.gain.exponentialRampToValueAtTime(.0001,t+Math.max(.03,duration));
  src.connect(filter);filter.connect(gain);const stereo=connect(gain,m,bus,pan);
  src.start(t,Math.random()*Math.max(0,4-duration-.03));src.stop(t+duration+.01);
  src.onended=()=>{src.disconnect();filter.disconnect();gain.disconnect();stereo?.disconnect();releaseVoice(m,bus);};
}
export function noise(duration:number,volume:number){filteredNoise(duration,volume,2400,"lowpass");}
const previousFoot:Partial<Record<FootSurface,number>>={};
export function footfall(place:FootSurface,running:boolean,crouched:boolean,left:boolean){
 const m=getMixer();if(!m||m.audio.state!=="running"||world.muted||!reserveVoice(m,"effects"))return;
 const a=m.audio,half=footVariantCount/2;
 let index=(left?0:half)+Math.floor(Math.random()*half);
 if(index===previousFoot[place])index=(left?0:half)+(index+1)%half;
 previousFoot[place]=index;
 const key=place+":"+index;
 let buffer=m.footBuffers.get(key);
 if(!buffer){
   const pcm=bakedFootstep(place,index);
   buffer=a.createBuffer(1,pcm.length,footSampleRate);buffer.getChannelData(0).set(pcm);
   // Bounded cache, at most ~750 KiB. One transient node per footfall.
   if(m.footBuffers.size>=18)m.footBuffers.delete(m.footBuffers.keys().next().value!);
   m.footBuffers.set(key,buffer);
 }else{
   m.footBuffers.delete(key);m.footBuffers.set(key,buffer);
 }
 const sound=a.createBufferSource(),gain=a.createGain(),p=footPlayback(running,crouched,Math.random());
 sound.buffer=buffer;sound.playbackRate.value=p.rate;gain.gain.value=p.gain;
 sound.connect(gain);const stereo=connect(gain,m,"effects",left?-.10:.10);
 sound.onended=()=>{sound.disconnect();gain.disconnect();stereo?.disconnect();releaseVoice(m,"effects");};
 sound.start();
}
export function impact(level:number=1,pan=0){
  filteredNoise(.32,.43*level,1600,"lowpass",pan);
  tone(77,.29,.26*level,"sine",30,"effects",pan);
  filteredNoise(.105,.18*level,3000,"bandpass",pan,"effects",.004);
}
export function firing(kind:number,pan=0,gain=1){
  if(kind>=4){filteredNoise(.15,.16*gain,900,"bandpass",pan);return;}
  const heavy=kind===2;
  filteredNoise(heavy?.32:.17,(heavy?.64:.43)*gain,heavy?2800:4600,"lowpass",pan,"effects",.002);
  tone(heavy?96:138,heavy?.25:.12,.26*gain,"sine",42,"effects",pan);
  filteredNoise(heavy?.40:.22,.10*gain,700,"bandpass",pan,"effects",.02);
}
/** One bounded transient voice for an entire multi-syllable song. */
export function birdsong(kind:BirdMotif,variant:number,pan:number,gain:number){
  const m=getMixer();if(!m||m.audio.state!=="running"||world.muted||gain<=.02||!reserveVoice(m,"ambience"))return;
  const a=m.audio,index=(variant>>>0)%8,key=kind+":"+index;
  let buffer=m.birdBuffers.get(key);
  if(!buffer){
    const phrase=renderBirdPhrase(kind,index);
    buffer=a.createBuffer(1,phrase.length,birdBufferRate);buffer.getChannelData(0).set(phrase);
    // FIFO bounds the cache (~0.65 MiB even on low-end mobile).
    if(m.birdBuffers.size>=8)m.birdBuffers.delete(m.birdBuffers.keys().next().value!);
    m.birdBuffers.set(key,buffer);
  }
  const src=a.createBufferSource(),level=a.createGain(),filter=a.createBiquadFilter();
  src.buffer=buffer;src.playbackRate.value=.96+Math.random()*.08;
  level.gain.value=.18*clamp(gain);
  filter.type="lowpass";filter.frequency.value=2200+clamp(gain)*6700;
  src.connect(filter);filter.connect(level);const stereo=connect(level,m,"ambience",pan);
  src.onended=()=>{src.disconnect();filter.disconnect();level.disconnect();stereo?.disconnect();releaseVoice(m,"ambience");};
  src.start();
}
export function wildlifeCall(kind:"bird"|"dog"|"infected"|"night",pan:number,gain:number){
  if(kind==="bird"){
    birdsong("finch",Math.floor(Math.random()*8),pan,gain);
  }else if(kind==="night"){
    tone(3700,.07,.017*gain,"sine",3900,"ambience",pan);
    tone(3700,.07,.014*gain,"sine",3900,"ambience",pan,(world.audio?.currentTime??0)+.17);
  }else{
    const f=kind==="dog"?160:85;
    tone(f,.23,.09*gain,"triangle",f*.66,"ambience",pan);
    filteredNoise(.31,.22*gain,kind==="dog"?1050:400,"bandpass",pan,"ambience");
  }
}
/** Bounded continuous layers, with smooth gain ramps, no per-frame node allocation. */
export function audioLayer(key:string,volume:number,frequency:number,cutoff:number,pan=0,type?:OscillatorType){
  const m=getMixer();if(!m)return;
  let loop=m.loops[key];
  if(!loop){
    if(Object.keys(m.loops).length>=19)return;
    const a=m.audio,gain=a.createGain(),filter=a.createBiquadFilter(),stereo=a.createStereoPanner();
    gain.gain.value=0;filter.type="lowpass";filter.Q.value=.58;
    let osc:OscillatorNode|undefined;
    if(type){osc=a.createOscillator();osc.type=type;osc.frequency.value=frequency;osc.connect(filter);osc.start();}
    else {const src=a.createBufferSource();src.buffer=m.noise;src.loop=true;src.connect(filter);src.start(0,Math.random()*3);}
    filter.connect(gain);gain.connect(stereo);stereo.connect(m.ambience);
    loop=m.loops[key]={gain,filter,pan:stereo,osc};
  }
  const t=m.audio.currentTime;
  ramp(loop.gain.gain,m.active&&!world.muted?clamp(volume):0,t,.19);
  ramp(loop.filter.frequency,Math.max(65,cutoff),t,.18);
  ramp(loop.pan.pan,clamp(pan,-1,1),t,.18);
  if(loop.osc)ramp(loop.osc.frequency,Math.max(20,frequency),t,.08);
}
export function adaptiveScore(mood:MusicMood){
  const m=getMixer();if(!m||world.muted||!m.active||m.audio.state!=="running")return;
  const t=m.audio.currentTime,p=score[mood];
  if(m.mood!==mood){m.mood=mood;m.step=0;m.nextBeat=t+.06;}
  if(m.nextBeat<t-.2)m.nextBeat=t+.05;
  if(m.nextBeat>t+.18)return;
  const beat=60/p.bpm,b=m.step++,chord=p.chords[Math.floor(b/8)%p.chords.length],start=m.nextBeat;
  m.nextBeat+=beat*.5;
  // Slow harmonic phrases with a restrained piano-like pluck and moving low pad.
  if(b%8===0)for(let i=0;i<chord.length;i++)
    tone(midi(chord[i]-(i===0?12:0)),beat*3.93,mood==="danger"?.067:.061,"sine",midi(chord[i]-(i===0?12:0)),"music",i%2?.28:-.24,start,.30);
  if(b%2===0&&(mood==="danger"||b%8!==6)){
    const note=p.melody[(Math.floor(b/2)+Math.floor(b/16)*3)%p.melody.length],f=midi(note);
    tone(f,beat*1.5,.071,"triangle",f,"music",b%4?.25:-.23,start,.019);
    tone(f*2,beat*.68,.017,"sine",f*2,"music",0,start,.008);
  }
  if(mood==="danger"&&b%4===0)tone(midi(chord[0]-12),beat*.84,.11,"triangle",36,"music",0,start,.021);
}
export function thunder(){
  filteredNoise(2.6,.38,230,"lowpass",-.23,"effects",.12);
  filteredNoise(1.40,.17,650,"lowpass",.35,"effects",.07);
  tone(48,1.9,.125,"sine",27,"effects",0,undefined,.16);
}
export function carDoor(){
  filteredNoise(.18,.26,710);
  filteredNoise(.055,.105,2400,"bandpass",0,"effects",.002);
  tone(108,.15,.13,"triangle",46);
}
export function engineStart(){
  tone(42,.65,.15,"sawtooth",92,"effects",0,undefined,.09);
  filteredNoise(.46,.19,340,"lowpass",0,"effects",.08);
}
