import {test,expect} from "vitest";
import {writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {materialGrain} from "../src/engine/materialGrain";
import {generate,terrain,shore,urbanDistricts,mountainAt} from "../src/engine/region";
import {habitat,isMountain,localPrecipitation} from "../src/engine/biomes";
import {massifsForSeed,massifTile} from "../src/engine/massifs";
import {streetPatches} from "../src/engine/streetSurfaces";
import {drawRoadDamage,potholeSeverity} from "../src/engine/roadDecay";
import {sample,seedKey} from "../src/engine/scenery";
import {vegetationCover,vegetationPalette} from "../src/engine/surfacePalette";
import {grassCount,blendFog} from "../src/config/polish";
import {qualityProfiles} from "../src/config/qualityProfiles";
import {groundWetnessStep,bogStep,mudDepth,vehicleSpec} from "../src/config/offroad";
import {waterPhysics,rutGain,wheelHandling} from "../src/config/vehiclePhysics";
import {transferFuel,fuelCanisterLiters} from "../src/config/fuelTransfer";
import {SimulationClock} from "../src/config/simulationClock";
import {weapons} from "../src/config/weapons";
import {valleyLight,sunlightDirection} from "../src/config/valleyLight";
import {cloudLighting} from "../src/config/cloudCover";
import {rainVisualProfile} from "../src/config/rainSurface";
import {frontier,brushLimit,brushBatch,tileKey,type BrushCell} from "../src/config/brushSpread";
import {grassMark,markGrass} from "../src/engine/grassMarks";
import {planWildlife} from "../src/config/animals";
import {humanPose} from "../src/engine/humanPose";
import {legacyChallenge,remoteChallenge,reachStep,tuningMin,tuningMax,signalStrength,type FieldPuzzle} from "../src/config/fieldChallenges";
import {planExpedition,expeditionFuelPerMeter} from "../src/config/expedition";
import {story} from "../src/config/expeditionStory";
import {operations} from "../src/config/fieldOperations";
import {balance} from "../src/config/balance";
import {schema} from "../src/config/save";
const N=1000;
type Row={id:number,domain:string,scenario:string,passed:boolean,observation:string,metric:Record<string,number|string|boolean>};
const rows:Row[]=[];
const counts:Record<string,{cases:number;passed:number;failed:number;observations:Record<string,number>}>={};
const run=(domain:string,scenario:string,passed:boolean,metric:Row["metric"],observation="")=>{
 const c=counts[domain]??={cases:0,passed:0,failed:0,observations:{}};
 c.cases++;c.passed+=Number(passed);c.failed+=Number(!passed);
 if(observation)c.observations[observation]=(c.observations[observation]??0)+1;
 rows.push({id:rows.length+1,domain,scenario,passed,observation,metric});
};
const rng=(i:number,lane:number)=>sample(0x74a996,i,lane,161);
const finite=(...v:number[])=>v.every(Number.isFinite);
const unit=(v:number)=>Number.isFinite(v)&&v>=0&&v<=1;
const styles=["sedan","pickup","van"] as const;
function puzzleOK(p:FieldPuzzle){
 if(p.kind==="radio")return p.frequency>=tuningMin&&p.frequency<=tuningMax&&signalStrength(p.frequency,p.frequency)===100&&(!p.reply||p.reply.answer>=0&&p.reply.answer<p.reply.options.length);
 if(p.kind==="evidence")return p.items.some(x=>x.relevant)&&p.items.some(x=>!x.relevant);
 if(p.kind==="sequence")return new Set(p.order).size===p.order.length&&p.order.every(x=>x>=0&&x<p.controls.length);
 const q=[p.start],seen=new Set(q);
 for(let i=0;i<q.length;i++)for(const target of [q[i]-1,q[i]+1,q[i]-p.size,q[i]+p.size])
  if(reachStep(q[i],target,p.size)&&!p.blocked.includes(target)&&!seen.has(target)){seen.add(target);q.push(target);}
 return seen.has(p.finish);
}
test("diagnostic audit: 10,000 independent input scenarios on current game functions",()=>{
 const began=performance.now();
 // 1000 UV samples, including shifted coordinates, check periodic maps.
 for(let i=0;i<N;i++){
  const u=Math.floor(rng(i,1)*8192)/8192,v=Math.floor(rng(i,2)*8192)/8192;
  const a=materialGrain(u,v),b=materialGrain(u+1,v-1),c=materialGrain(u+.001,v+.001);
  const delta=a.reduce((s,n,j)=>s+Math.abs(n-c[j]),0);
  run("materials",u+","+v,a.every((n,j)=>n===b[j]&&n>=0&&n<=255)&&finite(delta),{rock:a[0],concrete:a[1],asphalt:a[2],delta});
 }
 // 10 real world seeds, 100 varied geographic points and 100 city chunks each.
 for(let seedIndex=0;seedIndex<10;seedIndex++){
  const seed=seedIndex===0?"dawn":"audit-geography-"+seedIndex,key=seedKey(seed);
  generate(seed);
  const districts=[...urbanDistricts.values()].filter(d=>d.kind==="metro");
  const cityChunks=districts.map(d=>{
   const list:{x:number,z:number,rank:number}[]=[];
   for(let x=Math.floor((d.hub.x-d.extent*.85)/32);x<=Math.floor((d.hub.x+d.extent*.85)/32);x++)
    for(let z=Math.floor((d.hub.z-d.extent*.85)/32);z<=Math.floor((d.hub.z+d.extent*.85)/32);z++)
     list.push({x:x*32,z:z*32,rank:sample(key,x,z,164)});
   return list.sort((a,b)=>a.rank-b.rank);
  });
  const ranges=massifsForSeed(seed);
  const rangeCoords=[];
  for(let a=-4;a<=4;a++)for(let b=-4;b<=4;b++){
   const r=ranges((a+.5)*massifTile,(b+.5)*massifTile);
   if(r)rangeCoords.push(r);
  }
  for(let j=0;j<100;j++){
   const i=seedIndex*100+j,r=rangeCoords[j%Math.max(1,rangeCoords.length)];
   const x=j<35?(rng(i,3)-.5)*1200:j<70?(rng(i,3)-.5)*65000:r?r.x+(rng(i,3)-.5)*r.minor:0;
   const z=j<35?(rng(i,4)-.5)*1200:j<70?(rng(i,4)-.5)*65000:r?r.z+(rng(i,4)-.5)*r.minor:0;
   const t=terrain(x,z),kind=habitat(t),cover=vegetationCover(t,kind),pal=vegetationPalette(t,kind,cover);
   const slope=Math.abs(t.h-terrain(x+1,z).h);
   const noSnow=kind!=="snow"||!!mountainAt(x,z)&&isMountain(t.h,t.cold,t.snowline);
   run("terrain",seed+":"+x.toFixed(1)+","+z.toFixed(1),finite(t.edge,t.h,t.patch,t.forest,pal.ground,slope)&&unit(cover)&&noSnow,
    {kind,h:t.h,edge:t.edge,cover,slope,urban:t.surface??"none"},slope>1.5?"steep_1m_gradient":"");
   const d=districts[j%districts.length];
   const spot=cityChunks[j%districts.length][Math.floor(j/districts.length)];const xx=spot.x,zz=spot.z;
   const box={x0:xx,z0:zz,x1:xx+32,z1:zz+32};
   const p=streetPatches(d.streets,box,shore),damage=drawRoadDamage(key,d,box,p,shore);
   const safe=damage.every(s=>s.scrub?shore(s.scrub.x,s.scrub.z)>1.9:s.vertices.every(v=>v.x>=xx-1e-6&&v.x<=xx+32+1e-6&&v.z>=zz-1e-6&&v.z<=zz+32+1e-6&&shore(v.x,v.z)>1.9));
   const width=potholeSeverity(key,d,xx+16,zz+16,shore);
   run("urban_roads",seed+":"+d.id+":"+xx+","+zz,safe&&unit(width)&&damage.length<500,{patches:p.length,damage:damage.length,bridge:p.filter(q=>q.kind==="deck").length,severity:width},damage.length>240?"high_detail_chunk":"");
  }
 }
 for(let i=0;i<N;i++){
  const hour=rng(i,7)*24,rain=rng(i,8),storm=rng(i,9),dt=.05+rng(i,10)*45,old=rng(i,11),sky=valleyLight(hour,storm),dir=sunlightDirection(hour);
  const w=groundWetnessStep(old,rain,storm,dt),split=groundWetnessStep(groundWetnessStep(old,rain,storm,dt/2),rain,storm,dt/2);
  const fog=blendFog(.004,.016,dt,qualityProfiles.fog),cloud=cloudLighting(dt,sky.sun,storm,rain,0,0,true,false),rainVisual=rainVisualProfile(rain,storm,i%2===0,false);
  const precip=localPrecipitation(2,false,-5,false);
  run("weather_lighting",hour.toFixed(3)+":"+rain.toFixed(4),unit(w)&&Math.abs(w-split)<1e-9&&finite(dir.x,dir.y,dir.z,fog,cloud.strength)&&fog>=.004&&fog<=.016&&unit(cloud.strength)&&unit(rainVisual.coverage)&&precip!==2,
   {hour,w,cloud:cloud.strength,rainCount:rainVisual.count,fog,norm:Math.hypot(dir.x,dir.y,dir.z)});
 }
 for(let i=0;i<N;i++){
  const s=styles[i%3],spec=vehicleSpec(s),pct=rng(i,12)*100,stock=rng(i,13)*60,can=i%4,depth=rng(i,14)*1.8;
  const f=transferFuel(spec.liters,pct,stock,can),tankAdded=(f.tankPercent-pct)/100*spec.liters;
  const massDelta=(f.reserve+f.amount)-(stock+(can-f.canisters)*fuelCanisterLiters);
  const w=waterPhysics(depth,depth,rng(i,15),.033,s),bog=bogStep({sink:rng(i,16),last:i%2?1:-1,release:0},rng(i,17),i%2?-1:1,rng(i,18)*8,spec.grip,.033);
  const soil=mudDepth({wet:i%2===0,edge:1+rng(i,19)*12,road:i%2?1:12,h:rng(i,20)*4,patch:rng(i,21)*2-1},rng(i,22));
  const rut=rutGain(soil,1,rng(i,23)*6,rng(i,24),.03),handling=wheelHandling(i%16);
  run("vehicles",s+":"+i,Math.abs(massDelta)<.051&&Math.abs(tankAdded-f.amount)<.051&&unit(w.waterlog)&&unit(w.power)&&unit(bog.sink)&&unit(soil)&&rut>=0&&handling.speed>0&&f.reserve<=60.00001,
   {tankAdded,waterlog:w.waterlog,bog:bog.sink,rut,canistersOpened:can-f.canisters,canisterLiters:fuelCanisterLiters});
 }
 for(let i=0;i<N;i++){
  let cells:BrushCell[]=[{x:.5,z:.5,born:0}];const mask=(x:number,z:number)=>Math.abs(x)<10&&Math.abs(z)<10&&Math.floor(x)!==3&&(sample(43,Math.floor(x),Math.floor(z),i%233)>.12||x<1);
  let bounded=true;
  for(let t=1;t<=11;t++){const next=frontier(cells,mask,t);bounded&&=next.length<=brushBatch;cells.push(...next);}
  const marks=new Set<string>();markGrass(marks,"0,0","flat");markGrass(marks,"0,0","ash");markGrass(marks,"0,0","flat");
  const patch=rng(i,25)*2-1,noise=rng(i,26),wet=i%3===0,high=grassCount(patch,noise,wet,false,qualityProfiles.grass),low=grassCount(patch,noise,wet,true,qualityProfiles.grass);
  run("vegetation_fire","mask:"+i,bounded&&cells.length<=brushLimit&&new Set(cells.map(c=>tileKey(c.x,c.z))).size===cells.length&&cells.slice(1).every(p=>mask(p.x,p.z))&&grassMark(marks,"0,0")==="ash"&&low<=high,
   {burned:cells.length,high,low},high===0?"bare_sample":low===0?"low_detail_bare_sample":"");
 }
 for(let i=0;i<N;i++){
  const cx=Math.floor(rng(i,27)*500)-250,cz=Math.floor(rng(i,28)*500)-250;
  const seed="fauna-audit-"+i,pre=planWildlife(seed,cx,cz,false,()=>true),post=planWildlife(seed,cx,cz,true,()=>true);
  const swim=i%5===0?1:0,pose=humanPose({time:i*.23,phase:rng(i,29)*Math.PI*2,move:rng(i,30),run:rng(i,31),low:rng(i,32),swim,strafe:rng(i,33)*2-1,forward:rng(i,34)*2-1,aim:rng(i,35),reload:rng(i,36),melee:rng(i,37),hit:rng(i,38),recoil:rng(i,39),health:rng(i,40)*100});
  const limbs=[...Object.values(pose.leg(1)),...Object.values(pose.leg(-1)),...Object.values(pose.stroke(1)),...Object.values(pose.stroke(-1))];
  run("fauna_animation",seed+":"+cx+","+cz,pre.every(x=>!x.infected)&&post.length<=4&&new Set(post.map(x=>x.animalId)).size===post.length&&finite(...limbs,pose.bob,pose.lean)&&(!swim||pose.gunAim===0),{normal:pre.length,post:post.length,infected:post.filter(a=>a.infected).length,swim});
 }
 for(let i=0;i<N;i++){
  const seed="puzzle-audit-"+i,task=["signal","search","cross"][i%3] as "signal"|"search"|"cross";
  const p=i%2===0?legacyChallenge(i%12,"Пост",seed):remoteChallenge(i%72,task,"Пост","Посёлок","Свидетельство",seed);
  const signature=p.kind==="radio"?"radio":p.kind==="evidence"?p.items.map(s=>s.name).sort().join("|"):p.kind==="sequence"?p.controls.slice().sort().join("|"):p.kind+":grid:"+p.size;
  run("quests",seed,puzzleOK(p),{kind:p.kind,signature});
 }
 for(let k=0;k<20;k++){
  const seed="expedition-audit-"+k,plan=planExpedition(seed,{x:-140,z:-54});
  for(let j=0;j<50;j++){
   const m=plan[(j*31+k)%72],fuel=m.distance*expeditionFuelPerMeter;
   run("campaign",seed+":"+m.index,m.trail.every(p=>finite(p.x,p.z))&&m.distance>=m.lowerBound&&m.distance<16000&&plan.length===72&&m.stops.at(-1)?.x===m.x&&m.stops.at(-1)?.z===m.z,
    {mission:m.index,task:m.task,distance:m.distance,total:plan.at(-1)!.cumulative,fuelPct:fuel,minutesAt60:m.distance/1000},m.distance>12000?"long_linear_travel":"");
  }
 }
 for(let i=0;i<N;i++){
  const fps=Math.round(12+rng(i,41)*108),clock=new SimulationClock();
  let elapsed=0;
  for(let f=0;f<fps*2;f++)clock.advance(1/fps,dt=>{elapsed+=dt;});
  const clockRate=elapsed/2;
  const s=styles[i%3],capacity=vehicleSpec(s).liters;
  const car={x:rng(i,42)*9e5,z:rng(i,43)*9e5,angle:rng(i,44)*6.28,hp:100,maxHp:160,color:0,speed:rng(i,45)*25,vx:0,vz:0,hitCD:0,fuel:rng(i,46)*100,style:s};
  const valid=schema.shape.cars.safeParse([car]).success,invalidFuel=schema.shape.cars.safeParse([{...car,fuel:101}]).success;
  const player={x:car.x,z:car.z,angle:0,hp:100,step:0,stamina:-20,meds:1,car:-1,invincible:0};
  const fixed=schema.safeParse({player,cars:[{...car,hp:9999}],people:[],choices:[],ending:"",
     weapons:weapons.map(w=>[w.ammo,Number.isFinite(w.reserve)?w.reserve:null]),currentWeapon:0,
     elapsed:56,dayTime:15,kills:0,wave:1,waveTime:0,weatherIndex:0,weatherTime:0,
     generated:[],destroyed:[],collected:[],zombies:[],drops:[]});
  const excessiveHP=!fixed.success||fixed.data.cars[0].hp>fixed.data.cars[0].maxHp;
  const negativeStamina=!fixed.success||fixed.data.player.stamina<0;
  run("save_performance",s+":"+i,valid&&!invalidFuel&&Math.abs(clockRate-1)<.01&&!excessiveHP&&!negativeStamina,
    {fps,clockRate,excessiveHP,negativeStamina,localFullTankKm:100/balance.fuelPerMeter/1000,expeditionFullTankKm:100/expeditionFuelPerMeter/1000,capacity});

 }
 const report={count:rows.length,elapsedMs:Math.round(performance.now()-began),domains:counts,
  missionTypes:story.flat().reduce((s,m)=>(s[m[2]]=(s[m[2]]??0)+1,s),{} as Record<string,number>),
  fieldOperationPosts:Object.keys(operations).length,
  fieldOperationTypes:[...new Set(Object.values(operations).flat().map(s=>s[0]))],
  uniqueQuestSignatures:new Set(rows.filter(r=>r.domain==="quests").map(r=>r.metric.signature)).size,
  failures:rows.filter(r=>!r.passed).slice(0,100),
  note:"Diagnostic cases call real runtime functions. No claim of 10,000 full browser playthroughs or FPS measurements."};
 // Standards-compliant CSV, including nested structured metric fields.
 const proper=["id,domain,scenario,passed,observation,metric",...rows.map(r=>[r.id,r.domain,r.scenario,r.passed,r.observation,JSON.stringify(r.metric)].map(x=>'"'+String(x).replaceAll('"','""')+'"').join(","))].join("\n")+"\n";
 if(process.env.DAWN_AUDIT_REPORT){
   writeFileSync(process.env.DAWN_AUDIT_REPORT+".csv",proper);
   writeFileSync(process.env.DAWN_AUDIT_REPORT+".json",JSON.stringify({...report,sha256:createHash("sha256").update(proper).digest("hex")},null,2)+"\n");
 }
 console.log("FULL GAME AUDIT",JSON.stringify(report));
 expect(rows.length).toBe(10000);expect(new Set(rows.map(r=>r.domain+":"+r.scenario)).size).toBe(10000);expect(Object.values(counts).every(c=>c.cases===N)).toBe(true);
},180000);
