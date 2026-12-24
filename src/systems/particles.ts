import {wetRoadSprays} from "../config/wheelSpray";
import {playerHeight,world} from "../engine/state";
import {rand} from "../engine/math";
import {terrain,elevation,atBuilding} from "../engine/region";
import {habitat} from "../engine/biomes";
import {waterDepth,footContactSurface} from "../engine/river";
import {sky} from "../engine/skyState";
import {selectFootSurface,strideDistance} from "../config/audioDesign";
import {admitEffect,burstKind,createEffect,footEffect,stepEffect,type EffectKind} from "../config/effectDesign";
import {effectDiagnostics,prepareEffectSprites,softParticleCap,softParticles} from "../engine/effectSprites";
const emitRolls=()=>[Math.random(),Math.random(),Math.random(),Math.random(),Math.random(),Math.random()];
export function softBurst(kind:EffectKind,x:number,y:number,z:number,color:number,count:number,energy:number,bias?:{x:number;z:number}){
 if(Math.hypot(x-world.player.x,z-world.player.z)>54||count<=0)return;
 prepareEffectSprites();
 const base=elevation(x,z);
 for(let i=0;i<Math.min(22,count);i++){
  const cap=softParticleCap();
  const at=softParticles.length<cap?softParticles.length:admitEffect(kind,softParticles.map(p=>p.kind),cap);
  if(at<0){effectDiagnostics.skipped++;continue;}
  const p=createEffect(kind,x,base+y,z,base,color,energy,emitRolls());
  if(bias){p.vx+=bias.x;p.vz+=bias.z;}
  if(at===softParticles.length)softParticles.push(p);else softParticles[at]=p;
  effectDiagnostics.emitted++;
 }
}
export function burst(x:number,y:number,z:number,color:number,count:number,speed:number){
 const kind=burstKind(color);
 // Soft particles replace rigid smoke/dust/water cubes, but a very small
 // number of original geometric chips remain for solid material fracture.
 softBurst(kind,x,y+playerHeight(),z,color,count*(kind==="chip"?1:2),speed);
 if(kind==="chip"&&count>=3){
  for(let i=0;i<Math.min(4,Math.ceil(count/4))&&world.particles.length<150;i++){
   world.particles.push({x,y:y+playerHeight(),z,vx:rand(-speed,speed),vz:rand(-speed,speed),vy:rand(.8,speed+1),color,size:rand(.05,.13),life:rand(.24,.62)});
  }
 }
}
let lx=Infinity,lz=Infinity,last=-Infinity,walked=0,left=false,carWas=false,seed="";
function footsteps(){
 const p=world.player,c=!!p.car,d=Math.hypot(p.x-lx,p.z-lz);
 if(last>world.elapsed||seed!==world.seed){softParticles.length=0;seed=world.seed;walked=0;}
 if(last>world.elapsed||d>4.5||c!==carWas){walked=0;lx=p.x;lz=p.z;last=world.elapsed;carWas=c;return;}
 lx=p.x;lz=p.z;last=world.elapsed;
 if(d<.001||world.floor!==1||world.lift){walked=0;return;}
 walked+=d;
 if(p.car){
  if(walked<1.6)return;walked%=1.6;
  const car=p.car,g=terrain(car.x,car.z),wet=waterDepth(car);
  if(Math.abs(car.speed)<1.5)return;
  if(wet>.035)softBurst("splash",car.x-Math.sin(car.angle)*1.25,.10,car.z-Math.cos(car.angle)*1.25,0x90b9cc,3,Math.min(2,Math.abs(car.speed)*.18));
  else if(g.road>4&&world.groundWetness<.40)softBurst("dust",car.x-Math.sin(car.angle)*1.3,.12,car.z-Math.cos(car.angle)*1.3,0xb5a58e,2,Math.min(2,Math.abs(car.speed)*.12));
  else if(world.groundWetness>.4){
   for(const spray of wetRoadSprays(car,world.groundWetness,(x,z)=>{
    const t=terrain(x,z);return {road:t.road,surface:t.surface,water:waterDepth({x,z}),inside:!!atBuilding({x,z},-.18)};
   }))softBurst("splash",spray.x,.10,spray.z,0xa9c6d1,spray.count,spray.energy,{x:spray.biasX,z:spray.biasZ});
  }
  return;
 }
 if(walked<.72)return;
 const g=terrain(p.x,p.z),kind=habitat(g),contact=footContactSurface(p,g);
 const length=strideDistance(world.running,world.crouching,contact.water);
 if(walked<length)return;
 walked%=length;left=!left;
 const surface=selectFootSurface({...g,...contact},!!g.surface&&g.surface!=="park"?"city":kind,!!atBuilding(p,-.4),world.mud);
 const effect=footEffect(surface,world.groundWetness,world.running);
 if(effect)softBurst(effect.kind,p.x+Math.cos(p.angle)*(left?-.16:.16),.05,p.z-Math.sin(p.angle)*(left?-.16:.16),effect.color,effect.count,effect.energy*(world.crouching?.55:1));
}
export function updateParticles(dt:number){
 footsteps();
 // O(n) stable compaction instead of splicing each dead particle.
 let kept=0;
 for(const p of world.particles){
  if(p.color===0x414440){softBurst("smoke",p.x,Math.max(.7,Math.min(3,p.y)),p.z,0x64645e,2,.75);continue;}
  p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;
  p.vy-=(world.zone===3?-5:13)*dt;p.life-=dt;
  if(p.y<.08){p.y=.08;p.vy*=-.28;p.vx*=.65;p.vz*=.65;}
  if(p.life>0)world.particles[kept++]=p;
 }
 world.particles.length=kept;
 kept=0;
 const wind=(sky.storm*.8+.12)*Math.sin(world.elapsed*.42);
 for(const p of softParticles){
  if(stepEffect(p,dt,wind,wind*.4))softParticles[kept++]=p;
 }
 softParticles.length=kept;
 world.tracers=world.tracers.filter(t=>{t.life-=dt;return t.life>0;});
}
