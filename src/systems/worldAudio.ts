import {acousticMix,audioThreat,distanceGain,musicMood,selectFootSurface,strideDistance,vehicleAcoustic,type MusicMood} from "../config/audioDesign";
import {birdActivity,birdInterval,birdMotif} from "../config/birdSong";
import {peaceful} from "../config/episode";
import {terrain} from "../engine/region";
import {footContactSurface} from "../engine/river";
import {vegetationCover} from "../engine/surfacePalette";
import {habitat} from "../engine/biomes";
import {sky} from "../engine/skyState";
import {world as w} from "../engine/state";
import {cityDrivers,cityPedestrians,cityActivityActors} from "./cityLife";
import {wildlife} from "./animals";
import {sheltered} from "./survival";
import {adaptiveScore,audioLayer,birdsong,filteredNoise,footfall,syncAudio,wildlifeCall} from "./audio";

let sampleAt=-1,callAt=0,birdAt=0,lastX=Infinity,lastZ=Infinity,lastTime=-1,stride=0,left=false,mood:MusicMood="peace";
let sample: {g:ReturnType<typeof terrain>;indoor:boolean;kind:ReturnType<typeof habitat>;water:boolean}|undefined;
function resetPosition(){lastX=w.player.x;lastZ=w.player.z;lastTime=w.elapsed;stride=0;}
export function updateWorldAudio(){
  if(!w.audio||w.audio.state!=="running"){sampleAt=-1;sample=undefined;resetPosition();return;}
  syncAudio(w.state);
  if(w.muted||w.state!=="playing"&&w.state!=="reading"){sampleAt=-1;sample=undefined;resetPosition();return;}
  if(w.elapsed<lastTime){sampleAt=-1;callAt=0;birdAt=0;sample=undefined;resetPosition();mood="peace";}
  const p=w.player,update=w.audio.currentTime>=sampleAt+.16||!sample;
  if(update){const g=terrain(p.x,p.z);sample={g,kind:habitat(g),indoor:!p.car&&sheltered(),water:footContactSurface(p,g).water};}
  const {g,kind,indoor,water}=sample!;
  const city=!!g.surface&&g.surface!=="park";
  const place=city?"city":kind;
  const night=w.dayTime<6||w.dayTime>20;
  const move=Math.hypot(p.x-lastX,p.z-lastZ);
  if(w.state==="playing"&&!p.car&&p.moving&&move<4.2&&move>.001){
    stride+=move;
    const length=strideDistance(w.running,w.crouching,water);
    if(stride>=length){
      stride%=length;left=!left;
      // Sample beneath the alternating foot at contact rather than a cached
      // material sample from several frames earlier (doorways and paths).
      const side=left?-.19:.19,at={x:p.x+Math.cos(p.angle)*side,z:p.z-Math.sin(p.angle)*side},foot=terrain(at.x,at.z);
      const footKind=habitat(foot),footPlace=foot.surface&&foot.surface!=="park"?"city":footKind;
      const covered=vegetationCover(foot,footKind);
      footfall(selectFootSurface({...foot,cover:covered,...footContactSurface(at,foot)},footPlace,sheltered(),w.mud),w.running,w.crouching,left);
    }
  }else if(move>4.2||p.car||!p.moving)stride=0;
  lastX=p.x;lastZ=p.z;lastTime=w.elapsed;
  adaptiveScore(mood);
  if(!update)return;
  sampleAt=w.audio.currentTime;
  const mix=acousticMix(place,sky.rain,sky.storm,night,indoor,!!p.car);
  const gust=.86+.14*Math.sin(w.elapsed*.61)+.09*Math.sin(w.elapsed*.23);
  audioLayer("wind",mix.wind*.19*gust,0,Math.min(mix.cutoff,320+sky.storm*320),-.18);
  audioLayer("rain",mix.rain*.28,0,Math.min(mix.cutoff,indoor?680:3100),.14);
  audioLayer("shore",mix.water*.18*(.86+.14*Math.sin(w.elapsed*1.1)),0,Math.min(mix.cutoff,480),-.32);
  // Nearest real traffic rather than artificial engine noise across empty cities.
  let nearest=36,trafficSpeed=0,trafficPan=0;
  for(const {car} of cityDrivers){
    const d=Math.hypot(car.x-p.x,car.z-p.z);
    if(d<nearest){nearest=d;trafficSpeed=Math.abs(car.speed);trafficPan=(car.x-p.x)/18;}
  }
  const traffic=distanceGain(nearest,36)*(indoor?.24:p.car?.50:1);
  audioLayer("traffic",traffic*(.052+Math.min(.12,trafficSpeed*.006)),42+trafficSpeed*3.1,220+trafficSpeed*14,trafficPan,"triangle");
  const count=cityPedestrians.length+cityActivityActors.length;
  audioLayer("crowd",peaceful(w.episode)&&city?Math.min(.12,count*.004)*(indoor?.3:1):0,0,510,.22);
  const c=p.car,engine=!!(c&&c.hp>0&&c.fuel>0&&(c.waterlog??0)<.86),speed=Math.abs(c?.speed??0);
  const road=vehicleAcoustic(speed,w.groundWetness,w.mud,g.road>4,!!c?.braking,c?c.hp/Math.max(1,c.maxHp):1,c?.bog?.sink??0,engine);
  audioLayer("engine",road.engine,road.rpm,210+speed*14,0,"sawtooth");
  audioLayer("engineBass",road.bass,road.rpm*.51,110,0,"sine");
  audioLayer("tyres",c?road.tyre:0,0,road.tyreFrequency,0);
  audioLayer("gravelRoll",c?road.gravel:0,0,1850,.12);
  audioLayer("wheelSlip",c?road.slip:0,0,2900,-.08);
  audioLayer("rattle",c?road.rattle:0,0,1280,.18);
  const rustling=place==="forest"||place==="marsh"?mix.nature*(.045+sky.storm*.065):0;
  audioLayer("foliage",rustling*gust,0,1650,-.37);
  audioLayer("roofRain",indoor?sky.rain*.045:c?sky.rain*.025:0,0,1550,.27);
  let nearestThreat=40,threatPan=0;
  if(!peaceful(w.episode)){
    for(const z of w.zombies){if(z.hp<=0||z.dead)continue;const d=Math.hypot(z.x-p.x,z.z-p.z);if(d<nearestThreat){nearestThreat=d;threatPan=(z.x-p.x)/12;}}
    for(const s of w.people){if(!s.hostile||s.hp<=0)continue;const d=Math.hypot(s.x-p.x,s.z-p.z);if(d<nearestThreat){nearestThreat=d;threatPan=(s.x-p.x)/12;}}
  }
  const danger=audioThreat(nearestThreat,w.gunshot,p.hp);
  mood=musicMood(peaceful(w.episode),indoor,danger,mood);
  const breath=!c&&p.stamina<35?Math.max(0,1-p.stamina/35):0;
  audioLayer("breath",breath*.15*(.35+.65*Math.max(0,Math.sin(w.elapsed*4.8))),0,430,0);
  let fire=0,firePan=0;
  for(const f of w.fires){const d=Math.hypot(f.x-p.x,f.z-p.z),strength=distanceGain(d,15);if(f.until>w.elapsed&&strength>fire){fire=strength;firePan=(f.x-p.x)/10;}}
  audioLayer("fire",fire*.19,0,1600,firePan);
  if(w.state!=="playing")return;
  const now=w.audio.currentTime,birdRate=birdActivity(place,w.dayTime,sky.rain,sky.storm,indoor,!!c,danger);
  if(now<callAt&&now<birdAt)return;
  // One bounded wildlife scan at audio event cadence, never per frame.
  let bird:{pan:number;gain:number;variant:number}|undefined,animal:{kind:"dog"|"infected";pan:number;gain:number}|undefined;
  for(const a of wildlife()){
    if(a.hp<=0)continue;
    const d=Math.hypot(a.x-p.x,a.z-p.z),gain=distanceGain(d,38)*(indoor?.26:1),pan=(a.x-p.x)/24;
    if(a.kind==="bird"&&!a.infected){
      if(gain>(bird?.gain??.025))bird={pan,gain,variant:a.variant};
    }else if(gain>(animal?.gain??.12))animal={kind:a.infected?"infected":"dog",pan,gain};
  }
  if(now>=birdAt){
    birdAt=now+birdInterval(birdRate,Math.random());
    if(birdRate>.055&&nearestThreat>=13&&w.gunshot<.18){
      const variant=Math.floor(Math.random()*24);
      if(bird)birdsong(birdMotif(place,bird.variant),variant,bird.pan,Math.min(1,bird.gain*(.48+birdRate*.78)));
      // Distant invisible flock; weaker and more diffuse than the actual nearby birds.
      else if(Math.random()<birdRate)birdsong(birdMotif(place,variant),variant,Math.random()*1.7-.85,birdRate*.39);
    }
  }
  if(now<callAt)return;
  callAt=now+3.0+Math.random()*5;
  if(nearestThreat<13){wildlifeCall("infected",threatPan,distanceGain(nearestThreat,20));return;}
  if(animal){wildlifeCall(animal.kind,animal.pan,animal.gain);return;}
  if(night&&mix.nature>.12)wildlifeCall("night",Math.random()*1.7-.85,mix.nature);
  if(fire>.2)filteredNoise(.18,fire*.14,3800,"bandpass",firePan,"ambience");
}
