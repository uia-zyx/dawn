import {writeFileSync} from "node:fs";
import {expect,test} from "vitest";
import {admitEffect,createEffect,effectAppearance,effectProfiles,footEffect,stepEffect,type EffectKind} from "../src/config/effectDesign";
import {admitVoice,footLayers,vehicleAcoustic,acousticMix,type AcousticPlace,type FootSurface,type AudioBus} from "../src/config/audioDesign";
test("60,000 deterministic gameplay-effect and audio profile scenarios",()=>{
 let seed=0x65b32c91;
 const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)|0;return (seed>>>0)/4294967296;};
 const kinds=Object.keys(effectProfiles) as EffectKind[];
 const surfaces:FootSurface[]=["floor","grass","gravel","mud","pavement","snow","water"];
 const places:AcousticPlace[]=["city","forest","marsh","shore","rock","snow","open"];
 const buses:AudioBus[]=["effects","ambience","music"];
 let checkedParticles=0,checkedAudio=0,checks=0,maxAlpha=0,maxLifetime=0,maxGain=0;
 const assert=(c:boolean,why:string)=>{checks++;if(!c)throw Error(why);};
 for(let i=0;i<36000;i++){
  const kind=kinds[i%kinds.length],rolls=Array.from({length:6},rand),energy=.05+rand()*3.95;
  const ground=rand()*50-25,p=createEffect(kind,rand()*100,ground+.12,rand()*100,ground,0xa0b0c0,energy,rolls);
  const a=effectAppearance(p),dt=.008+rand()*.092;
  let alive=true,iterations=0,previousAge=p.age;
  while(alive&&iterations++<440){
   alive=stepEffect(p,dt,rand()*6-3,rand()*6-3);
   const v=effectAppearance(p);
   assert(Number.isFinite(p.x+p.y+p.z+p.vx+p.vy+p.vz),"nonfinite particle");
   assert(p.age>=previousAge&&p.y>=ground+.024,"age/ground bounds");
   assert(v.alpha>=0&&v.alpha<=1&&v.width>0&&v.height>0,"appearance bounds");
   previousAge=p.age;maxAlpha=Math.max(maxAlpha,v.alpha);
  }
  assert(!alive&&iterations<440,"unbounded lifetime");assert(a.width>0&&a.alpha>=0,"initial appearance");
  const cap=96+i%97,current=Array.from({length:cap},(_,j)=>kinds[(j+i)%kinds.length]),at=admitEffect(kind,current,cap);
  assert(at<0||at<cap&&effectProfiles[current[at]].priority<effectProfiles[kind].priority,"admission priority");
  assert(admitEffect(kind,[],cap)===0,"admission below cap");maxLifetime=Math.max(maxLifetime,p.life);checkedParticles++;
 }
 for(let i=0;i<24000;i++){
  const place=surfaces[i%surfaces.length],running=rand()>.5,crouched=!running&&rand()>.5,roll=rand(),foot=footLayers(place,running,crouched,roll);
  for(const layer of [foot.body,foot.detail]){
   assert(layer.frequency>40&&layer.frequency<=12000&&layer.duration>0&&layer.duration<1&&layer.gain>=0&&layer.gain<=1,"foot audio profile");
   maxGain=Math.max(maxGain,layer.gain);
  }
  const wet=rand(),speed=rand()*45,bog=rand(),health=rand(),rough=rand()>.5,brake=rand()>.5,on=rand()>.2;
  const car=vehicleAcoustic(speed,wet,rand(),rough,brake,health,bog,on);
  for(const [name,value] of Object.entries(car)){
   assert(Number.isFinite(value)&&value>=0,"nonfinite vehicle sound");
   if(name!=="rpm"&&name!=="tyreFrequency")assert(value<=1,"vehicle sound gain");
  }
  assert(on||car.engine===0&&car.bass===0&&car.rattle===0,"stopped motor noise");
  const ambient=acousticMix(places[i%places.length],rand(),rand(),rand()>.5,rand()>.5,rand()>.5);
  for(const [name,value] of Object.entries(ambient))assert(Number.isFinite(value)&&value>=0&&(name==="cutoff"||value<=1),"ambient gain");
  const effect=footEffect(place,wet,running);
  assert(place==="floor"?effect===null:!!effect&&effect.count>0&&effect.count<=4,"foot particle profile");
  const active={effects:Math.floor(rand()*32),ambience:Math.floor(rand()*12),music:Math.floor(rand()*18)},bus=buses[i%3];
  const decision=admitVoice(bus,active);
  assert(!decision||active.effects+active.ambience+active.music<44,"voice cap");
  checkedAudio++;
 }
 const report={seed:"0x65b32c91",scenarios:checkedParticles+checkedAudio,particleScenarios:checkedParticles,audioScenarios:checkedAudio,assertions:checks,failures:0,maxAlpha,maxLifetime,maxFootGain:maxGain,note:"numerical pure-function scenarios, not a count of manual gameplay runs or shipped features"};
 expect(report.scenarios).toBe(60000);
 if(process.env.DAWN_EFFECT_SWEEP)writeFileSync(process.env.DAWN_EFFECT_SWEEP,JSON.stringify(report,null,2)+"\n");
},60000);
