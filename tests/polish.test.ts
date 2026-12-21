import { writeFileSync } from "node:fs";
import { expect, test } from "vitest";
import { route, endings } from "../src/config/route";
import { sequence } from "../src/config/film";
import { audibleLure } from "../src/config/lure";
import {
  blendFog, buildingCellSize, civilianLook, civilianLooks, fogProfile, gearLightness,
  grassCount, grassProfile, modelLightness, readingDuration, readingProfile,
} from "../src/config/polish";
import { atBuilding, expandAround, generate, sites } from "../src/engine/region";
import { makeSiteIndex } from "../src/engine/siteIndex";
import type { Point } from "../src/engine/types";

const by = (min:number, inc:number, n:number) => Array.from({length:n},(_,i)=>+(min+i*inc).toFixed(4));
const avg = (a:number[]) => a.reduce((x,y)=>x+y,0)/a.length;
const sq = (n:number) => n*n;
type Result={domain:string;variant:Record<string,number>;score:number;detail:Record<string,number>};
const luma=(n:number)=>.2126*(n>>16&255)+.7152*(n>>8&255)+.0722*(n&255);
const seeds=["dawn","winter","север","port","1986","valley"];

test("1,000 distinct candidates: 200 per system, compared with release 0.8.5",()=>{
  const rows:Result[]=[];
  const baselines:Result[]=[];
  let dst=rows;
  const add=(domain:string,variant:Record<string,number>,score:number,detail:Record<string,number>)=>
    dst.push({domain,variant,score:+score.toFixed(7),detail});
  const worlds=seeds.map(seed=>{
    generate(seed);
    expandAround({x:14847,z:-3584});
    const snapshot=[...sites], points:Point[]=[
      ...route.map(({x,z})=>({x,z})),
      ...sites.filter((_,n)=>n%15===0).flatMap(({x,z,radius:r})=>[
        {x,z},{x:x+r,z:z-r},{x:x-r-.01,z:z},{x:x+r+1,z:z+r+.5},
      ]),
      ...Array.from({length:220},(_,n)=>({x:Math.sin(n*21)*1450,z:Math.cos(n*5)*1450})),
    ];
    const checks=points.map((p,i)=>{
      const margin=[0,-.5,.75,2.1,4,8,16][i%7];
      const hit=snapshot.find(s=>Math.max(Math.abs(p.x-s.x),Math.abs(p.z-s.z))<=s.radius+margin);
      expect(atBuilding(p,margin)).toBe(hit);
      return {p,margin,hit};
    });
    return {snapshot,checks};
  });
  const worldCost=(size:number,legacy=false)=>{
    let candidates=0,cells=0,queries=0,mismatches=0;
    for(const {snapshot,checks} of worlds){
      const index=makeSiteIndex<(typeof snapshot)[number]>(size);
      for(const s of snapshot)index.add(s);
      cells+=index.cells;
      for(const {p,margin,hit} of checks){
        const slow=legacy&&margin>0;
        mismatches+=Number((slow?hit:index.find(p,margin))!==hit);
        candidates+=slow?snapshot.length:index.candidates(p,margin).length;
        queries++;
      }
    }
    add("world-index",{size},candidates/queries+cells/queries*.55+mismatches*1000,
      {candidates,cells,queries,mismatches});
  };
  for(const size of by(16,1,200))worldCost(size);
  const patches=Array.from({length:240},(_,i)=>({
    patch:Math.sin(i*19)*.92,noise:(Math.cos(i*11)+1)/2,wet:i%4===0,
  }));
  function foliage(density:number,patchWeight:number,lowScale:number){
    const profile={density,patchWeight,lowScale};
    const high=avg(patches.map(p=>grassCount(p.patch,p.noise,p.wet,false,profile)));
    const low=avg(patches.map(p=>grassCount(p.patch,p.noise,p.wet,true,profile)));
    const contrast=grassCount(.85,.5,true,false,profile)-grassCount(-.85,.5,false,false,profile);
    const bare=patches.filter(p=>grassCount(p.patch,p.noise,p.wet,false,profile)===0).length;
    add("foliage",profile,sq(high-5)+sq(low-1.6)+sq(contrast-6)*.065+bare*.007,
      {high,low,contrast,bare});
  }
  for(const density of by(3.1,.2,5))
    for(const patchWeight of by(2.4,.15,8))
      for(const lowScale of by(.34,.02,5))foliage(density,patchWeight,lowScale);

  function characters(brightness:number,gear:number){
    const looks=civilianLooks.map((_,i)=>civilianLook(i,brightness,gear));
    const mean=avg(looks.map(c=>luma(c.coat)));
    const gearNight=avg(looks.map(c=>luma(c.gear)*.58));
    const dark=looks.filter(c=>luma(c.coat)*.58<45).length;
    const clipped=looks.filter(c=>[c.coat,c.gear].some(n=>[0,8,16].some(s=>(n>>s&255)>=239))).length;
    const distinct=new Set(looks.map(c=>c.coat)).size;
    const adjacent=looks.filter(c=>Math.abs(luma(c.coat)-luma(c.gear))<8).length;
    add("characters",{brightness,gear},sq((mean-111)/14)+sq((gearNight-80)/9)+dark*.3+adjacent*.07+clipped*.25+(looks.length-distinct)*4,
      {mean,gearNight,dark,clipped,distinct,adjacent});
  }
  for(const brightness of by(.94,.022,10))
    for(const gear of by(.70,.025,20))characters(brightness,gear);

  const subtitles=[0,4,8,11].flatMap(chapter=>[true,false].flatMap(yes=>
    sequence(chapter,Array<boolean>(14).fill(yes),"").map(shot=>shot[2])))
    .concat(Object.keys(endings).flatMap(end=>sequence(14,[],end).map(shot=>shot[2])));
  const targets=subtitles.map(line=>Math.min(13,Math.max(6,2.5+[...line].length/13.8+
    (line.match(/[.…!?]/g)?.length??0)*.14)));
  function reading(lead:number,charsPerSecond:number){
    const profile={lead,charsPerSecond};
    const times=subtitles.map(line=>readingDuration(line,profile));
    const early=times.filter((t,i)=>t+.30<targets[i]).length;
    add("subtitles",profile,avg(times.map((t,i)=>sq(t-targets[i])*(t<targets[i]?1.7:1))),
      {min:Math.min(...times),max:Math.max(...times),samples:times.length,early});
  }
  for(const lead of by(2.1,.1,10))
    for(const rate of by(11.9,.18,20))reading(lead,rate);

  function weather(rise:number,clear:number){
    const profile={rise,clear};
    const arriving=blendFog(.008,.035,8,profile);
    const leaving=blendFog(.035,.008,10,profile);
    const step=blendFog(.008,.035,1/30,profile)-.008;
    add("weather-fog",profile,sq((arriving-.0276)*1000)+sq((leaving-.0168)*1000)+
      sq(Math.max(0,step-.00018)*10000)*.3,
      {arriving,leaving,step});
  }
  for(const rise of by(4,.25,20))
    for(const clear of by(6.7,.45,10))weather(rise,clear);

  dst=baselines;
  worldCost(72,true);
  foliage(3.5,3,.42);
  characters(1.04,1);
  reading(2.35,13.8);
  weather(6.3,10.3);
  const domains=[...new Set(rows.map(row=>row.domain))];
  const winners=domains.map(domain=>{
    const candidates=rows.filter(row=>row.domain===domain);
    expect(candidates).toHaveLength(200);
    expect(candidates.every(row=>Number.isFinite(row.score))).toBe(true);
    return candidates.reduce((a,b)=>a.score<=b.score?a:b);
  });
  expect(rows).toHaveLength(1000);
  expect(new Set(rows.map(row=>row.domain+JSON.stringify(row.variant))).size).toBe(1000);
  expect(rows.filter(row=>row.domain==="world-index").every(row=>row.detail.mismatches===0)).toBe(true);
  for(const [i,w] of winners.entries())expect(w.score).toBeLessThan(baselines[i].score);
  if(process.env.DAWN_POLISH_REPORT){
    const csv=["id,domain,score,p1,p2,p3",...rows.map((r,i)=>
      [i+1,r.domain,r.score,...Object.values(r.variant),...Array(3-Object.keys(r.variant).length).fill("")].join(","))];
    writeFileSync(process.env.DAWN_POLISH_REPORT+".csv",csv.join("\n")+"\n");
    writeFileSync(process.env.DAWN_POLISH_REPORT+".json",JSON.stringify({
      runs:rows.length,seeds,baseline:"0.8.5",disclaimer:"Heuristic measurements, not FPS, player studies or 1000 shipped features.",
      columns:Object.fromEntries(winners.map(r=>[r.domain,Object.keys(r.variant)])),
      comparison:winners.map((winner,i)=>({winner,baseline:baselines[i]})),
    },null,2)+"\n");
  }
  if(process.env.DAWN_POLISH_DRAFT!=="1")
    expect(winners.map(w=>w.variant)).toEqual([
      {size:buildingCellSize},grassProfile,{brightness:modelLightness,gear:gearLightness},readingProfile,fogProfile,
    ]);
},45_000);

test("neighboring site buckets preserve order for overlapping setbacks and support streaming removal",()=>{
  const index=makeSiteIndex<{x:number;z:number;radius:number;name:string}>(16);
  const first={x:17.2,z:1,radius:.8,name:"first"};
  const second={x:13,z:1,radius:1,name:"second"};
  index.add(first);index.add(second);
  expect(index.find({x:15,z:1},2)).toBe(first);
  index.remove(first);
  expect(index.find({x:15,z:1},2)).toBe(second);
  expect(index.find({x:15,z:1})).toBeUndefined();
});

test("lures expire and rain-limited hearing cannot select a distant lure",()=>{
  const lure={x:14,z:8,until:12};
  expect(audibleLure({x:0,z:0},lure,4,1)).toBe(lure);
  expect(audibleLure({x:0,z:0},lure,4,.45)).toBeUndefined();
  expect(audibleLure({x:0,z:0},lure,12,1)).toBeUndefined();
});
