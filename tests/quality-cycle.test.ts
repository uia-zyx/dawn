import {expect,test} from "vitest";
import {writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {gzipSync} from "node:zlib";
import {qualityBaseline as B,qualityProfiles as active} from "../src/config/qualityProfiles";
import {grassCount,readingDuration,blendFog} from "../src/config/polish";
import {groundWetnessStep,bogStep,vehicleSpec} from "../src/config/offroad";
import {rutGain} from "../src/config/vehiclePhysics";
import {rainVisualProfile} from "../src/config/rainSurface";
import {cloudLighting} from "../src/config/cloudCover";
import {contactLightLevel} from "../src/config/contactField";
import {sequence} from "../src/config/film";
import {legacyChallenge,reachStep,signalStrength,tuningMin,tuningMax} from "../src/config/fieldChallenges";
import {cityClass} from "../src/engine/urbanPlan";
import {seedKey,sample} from "../src/engine/scenery";
import {habitat,isMountain} from "../src/engine/biomes";
const sq=(x:number)=>x*x;
const n=(x:number)=>+x.toFixed(5);
const mean=(a:number[])=>a.reduce((u,v)=>u+v,0)/a.length;
const count=101;
type Domain=keyof typeof B;
type Params={ [name:string]:number };
type Result={params:Params;score:number;metrics:Params};
type Comparison={domain:Domain;variants:number;baseline:Result;winner:Result;improved:boolean};
const rows:string[]=["id,domain,param_1,param_2,score"];
const reports:Comparison[]=[];
const selected:Record<string,Params>={};
let id=0;
function sweep<P extends Params>(domain:Domain,baseline:P,key1:keyof P,key2:keyof P,lo1:number,step1:number,lo2:number,step2:number,score:(p:P)=>{score:number;metrics:Params}){
  const base={params:baseline,...score(baseline)};
  let best:Result={...base};
  const seen=new Set<string>();
  for(let i=0;i<count;i++)for(let j=0;j<count;j++){
    const p={...baseline,[key1]:n(lo1+i*step1),[key2]:n(lo2+j*step2)};
    const h=JSON.stringify(p);
    if(seen.has(h))throw Error("Duplicate "+domain);
    seen.add(h);
    const r=score(p);
    if(!Number.isFinite(r.score))throw Error("Nonfinite "+domain);
    const c={params:p,...r};
    if(c.score<best.score-1e-12)best=c;
    rows.push([++id,domain,p[key1],p[key2],r.score.toFixed(8)].join(","));
  }
  expect(seen.size).toBe(count*count);
  selected[domain]=best.params;
  reports.push({domain,variants:seen.size,baseline:base,winner:best,improved:best.score<base.score-1e-12});
}
const samples=Array.from({length:96},(_,i)=>({patch:Math.sin(i*19)*.94,noise:(Math.cos(i*11)+1)/2,wet:i%4===0}));
const subtitles=[0,4,8,11,30].flatMap(k=>sequence(k,Array<boolean>(14).fill(true),"").map(s=>s[2]));
const lengths=subtitles.map(s=>[...s].length);
const readingTargets=lengths.map((l,i)=>Math.min(13,Math.max(6,2.4+l/12.8+(subtitles[i].match(/[.!?…]/g)?.length??0)*.10)));
test("102010 measured variants across ten runtime systems and 24000 world/story seed checks",()=>{
 sweep("grass",B.grass,"density","lowScale",3.4,.01,.32,.002,p=>{
   const high=samples.map(s=>grassCount(s.patch,s.noise,s.wet,false,p));
   const low=samples.map(s=>grassCount(s.patch,s.noise,s.wet,true,p));
   const bare=high.filter(x=>x===0).length;
   const difference=grassCount(.8,.5,true,false,p)-grassCount(-.8,.5,false,false,p);
   return {score:sq(mean(high)-5.25)+sq(mean(low)-1.78)*2+bare*.045+sq(difference-5.8)*.04,
     metrics:{high:mean(high),low:mean(low),bare,variation:difference}};
 });
 sweep("fog",B.fog,"rise","clear",4.5,.05,6,.06,p=>{
   const arrive=blendFog(.0042,.0145,8,p),clear=blendFog(.0145,.0042,10,p);
   const maxStep=blendFog(.0042,.0145,1/30,p)-.0042;
   return {score:sq((arrive-.01185)*1000)+sq((clear-.0074)*1000)+sq(Math.max(0,maxStep-.00008)*10000)*.3,
     metrics:{arrive,clear,maxStep}};
 });
 sweep("reading",B.reading,"lead","charsPerSecond",1.9,.012,11.8,.025,p=>{
   let loss=0,early=0,total=0;
   for(let i=0;i<subtitles.length;i++){
     const v=readingDuration(subtitles[i],p);total+=v;
     const e=v-readingTargets[i];loss+=sq(e)*(e<0?1.8:1);
     if(e<-.25)early++;
   }
   return {score:loss/subtitles.length,metrics:{average:total/subtitles.length,early}};
 });
 sweep("moisture",B.moisture,"wetting","drain",18,.08,105,.4,p=>{
   const first=groundWetnessStep(0,1,1,1,p),wet=groundWetnessStep(0,1,1,60,p);
   const dry=groundWetnessStep(wet,0,0,15,p),late=groundWetnessStep(wet,0,0,60,p);
   const residual=groundWetnessStep(wet,0,0,900,p);
   return {score:sq(first-.045)+sq(wet-.94)*2+sq(dry-.84)*3+sq(late-.60)+Math.max(0,.79-dry)*50+residual*10,
     metrics:{first,wet,dry,late,residual}};
 });
 sweep("bog",B.bog,"effort","relief",.9,.002,.21,.001,p=>{
   let car={sink:0,last:0,release:0}, pickup={...car};
   for(let i=0;i<70;i++){
     car=bogStep(car,.95,1,.5,1,.02,p);pickup=bogStep(pickup,.95,1,.5,vehicleSpec("pickup").grip,.02,p);
   }
   const initial=car.sink, advantage=initial-pickup.sink;
   for(let i=0;i<150;i++)car=bogStep(car,.95,1,.5,1,.02,p);
   const idle=bogStep(car,.95,0,0,1,2,p);
   const rock=bogStep(idle,.95,-1,.3,1,.04,p);
   let recovered=rock;
   for(let i=0;i<100;i++)recovered=bogStep(recovered,.86,i<50?-1:1,1,1,.04,p);
   const solid=bogStep(recovered,0,1,3,1,2,p);
   return {score:sq(initial-.76)+sq(advantage-.13)*2+sq(recovered.sink-.44)+Math.max(0,.85-idle.sink)*100+solid.sink*100,
     metrics:{initial,advantage,idle:idle.sink,rock:rock.sink,recovered:recovered.sink,solid:solid.sink}};
 });
 sweep("rut",B.rut,"rolling","slip",.29,.001,.36,.001,p=>{
   const spin=rutGain(.85,1.18,1,.95,.08,p),roll=rutGain(.70,1,5,.1,.08,p),dry=rutGain(.13,1,7,.2,.08,p);
   return {score:sq((spin-.031)*1000)+sq((roll-.017)*1000)+Math.max(0,roll-spin)*500+dry*10000,
     metrics:{spin,roll,dry}};
 });
 sweep("rain",B.rain,"count","opacity",900,2,.50,.001,p=>{
   const clear=rainVisualProfile(1,0,false,false,p),storm=rainVisualProfile(1,1,false,false,p),low=rainVisualProfile(1,1,true,true,p);
   const visible=clear.count*clear.coverage*clear.opacity,heavy=storm.count*storm.coverage*storm.opacity;
   return {score:sq((visible-425)/20)+sq((heavy-710)/35)+sq((low.count-550)/80)*.12+Math.max(0,p.count-1000)*.0004,
     metrics:{visible,heavy,low:low.count}};
 });
 sweep("cloud",B.cloud,"strength","drift",.25,.001,.0048,.00003,p=>{
   const a=cloudLighting(0,1,0,0,0,0,true,false,p),b=cloudLighting(39,1,0,0,0,0,true,false,p);
   const storm=cloudLighting(39,1,1,1,0,0,true,false,p);
   const drift=Math.min(Math.abs(a.x-b.x),1-Math.abs(a.x-b.x));
   return {score:sq((a.strength-.29)*10)+sq((drift-.24)*10)+sq((storm.strength-.05)*10),metrics:{strength:a.strength,drift,storm:storm.strength}};
 });
 sweep("contact",B.contact,"ambient","canopy",.65,.0013,.55,.0023,p=>{
   const wall=contactLightLevel(.7,.2,p),underTree=contactLightLevel(.45,.72,p),
     darkest=contactLightLevel(.91,.91,p),unoccluded=contactLightLevel(0,0,p);
   return {score:sq(wall-.78)+sq(underTree-.71)+Math.max(0,.46-darkest)*100+sq(unoccluded-1),
     metrics:{wall,underTree,darkest,unoccluded}};
 });
 sweep("movement",B.movement,"sprint","staminaCost",7.5,.01,20,.04,p=>{
   // Actual continuous stamina/sprint balance, fixed player starts fully rested.
   const runTime=100/p.staminaCost,distance=p.sprint*runTime;
   return {score:sq(runTime-4.65)+sq((distance-37.1)/3)+sq(Math.max(0,p.sprint-8.2))*4,
     metrics:{runTime,distance,sprint:p.sprint}};
 });
 expect(id).toBe(102010);
 expect(reports.filter(r=>r.improved).length).toBeGreaterThanOrEqual(7);
 let storyChecks=0,worldChecks=0,metros=0,towns=0;
 for(let i=0;i<12000;i++){
   const seed="quality-"+i, key=seedKey(seed);
   const puzzle=legacyChallenge(i%12,"Пост",seed);
   if(puzzle.kind==="radio"){
     if(puzzle.frequency<tuningMin||puzzle.frequency>tuningMax||signalStrength(puzzle.frequency,puzzle.frequency)!==100)throw Error("radio "+seed);
     if(puzzle.reply&&(puzzle.reply.answer<0||puzzle.reply.answer>=puzzle.reply.options.length))throw Error("reply "+seed);
   }else if(puzzle.kind==="evidence"){
     if(!puzzle.items.some(s=>s.relevant)||!puzzle.items.some(s=>!s.relevant))throw Error("evidence "+seed);
   }else if(puzzle.kind==="sequence"){
     if(new Set(puzzle.order).size!==puzzle.order.length||puzzle.order.some(x=>x<0||x>=puzzle.controls.length))throw Error("sequence "+seed);
   }else{
     const q=[puzzle.start],seen=new Set(q);
     for(let k=0;k<q.length;k++)for(const target of [q[k]-1,q[k]+1,q[k]-puzzle.size,q[k]+puzzle.size])
       if(reachStep(q[k],target,puzzle.size)&&!puzzle.blocked.includes(target)&&!seen.has(target)){seen.add(target);q.push(target);}
     if(!seen.has(puzzle.finish))throw Error("crossing "+seed);
   }
   storyChecks++;
   const a=Math.round(sample(key,i,5,21)*18)-9,b=Math.round(sample(key,i,6,21)*18)-9;
   const c=cityClass(key,a,b);
   if(Math.abs(a)+Math.abs(b)<=1&&c!=="metro")throw Error("capital "+seed);
   metros+=Number(c==="metro");towns+=Number(c==="town");
   const ground={edge:1+sample(key,i,7,21)*23,road:sample(key,i,8,21)*20,
     h:sample(key,i,9,21)*42,wet:sample(key,i,10,21)>.6,forest:sample(key,i,11,21),patch:sample(key,i,12,21),
     snowline:i%5===0?18:Infinity};
   const kind=habitat(ground);
   if(kind==="snow"&&!isMountain(ground.h,0,ground.snowline))throw Error("snow "+seed);
   worldChecks++;
 }
 expect(storyChecks+worldChecks).toBe(24000);
 if(process.env.DAWN_QUALITY_SELECT==="1"){
   // Explicit opt-in; the normal test is read-only and validates the chosen
   // committed profile rather than silently editing code on every run.
   const path="src/config/qualityProfiles.ts";
   writeFileSync(path,"/** Measured runtime profiles; see docs/QUALITY-100K-RU.md. */\nexport const qualityBaseline="+JSON.stringify(B,null,2)+";\nexport const qualityProfiles="+JSON.stringify(selected,null,2)+";\n");
 }else expect(active).toEqual(selected);
 const csv=rows.join("\n")+"\n";
 const report={candidateVariants:id,scenarioChecks:storyChecks+worldChecks,iterations:id+storyChecks+worldChecks,worldChecks,storyChecks,metros,towns,
   score:"lower is better; heuristic simulation, not player-study or FPS",sha256:createHash("sha256").update(csv).digest("hex"),domains:reports};
 if(process.env.DAWN_QUALITY_REPORT){
   writeFileSync(process.env.DAWN_QUALITY_REPORT+".json",JSON.stringify(report,null,2)+"\n");
   writeFileSync(process.env.DAWN_QUALITY_REPORT+".csv.gz",gzipSync(csv));
 }
 console.log("QUALITY CYCLE",report.iterations,"passes,",reports.filter(r=>r.improved).length,"tuned profiles");
},90000);
