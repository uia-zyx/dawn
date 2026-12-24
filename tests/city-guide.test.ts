import { writeFileSync } from "node:fs";
import { expect,test } from "vitest";
import { cityGuide, localGuide, type GuideProfile } from "../src/config/cityGuide";
import { planEpisode } from "../src/engine/episodeLayout";
import { generate } from "../src/engine/region";
import type { Point } from "../src/engine/types";
const d=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.z-b.z);
const walk=(line:readonly Point[])=>line.slice(1).reduce((n,p,i)=>n+d(p,line[i]),0);

test("runs and scores 1,000 different navigation profiles on generated city routes",()=>{
  const paths:Point[][]=[];
  for(const seed of ["dawn","bridge","valley","north","port","аврора"]){
    generate(seed);
    const episode=planEpisode(seed), day=episode.office;
    paths.push(...day.stops.map(x=>x.path),day.returnPath);
  }
  const examples=paths.filter(p=>p.length>1).flatMap(path=>{
    const picks=new Set([0,Math.floor((path.length-1)/2),Math.max(0,path.length-2)]);
    return [...picks].map(i=>{
      const a=path[i],b=path[i+1],m=d(a,b)||1;
      const p={x:a.x+(b.x-a.x)*.46,z:a.z+(b.z-a.z)*.46};
      const off=(delta:number)=>({x:p.x+(b.z-a.z)*delta/m,z:p.z-(b.x-a.x)*delta/m});
      return {path,p,near:off(4),lost:off(18),forward:(m*.54)+walk(path.slice(i+1))};
    });
  });
  const result:{profile:GuideProfile;score:number; checks:number}[]=[];
  for(let l=0;l<10;l++)for(let r=0;r<10;r++)for(let w=0;w<10;w++){
    const profile={look:7+l*1.5,reconnect:6+r*2,ribbon:17+w*3};
    let score=0, checks=0;
    for(const {path,p,near,lost,forward} of examples){
      for(const [from,off] of [[p,0],[near,4],[lost,18]] as const){
        const g=localGuide(path,from,profile);
        if(!g.cue||!g.line.length||!Number.isFinite(g.offset)){
          score+=100_000;
          continue;
        }
        // Short maps already show the next turn. Penalize cues drawing
        // players far ahead or a route trace extending outside the map.
        const target=Math.min(off>12?g.offset:13+off/3,forward+off);
        const line=walk(g.line);
        score+=(d(from,g.cue)-target)**2*.67;
        score+=(line-Math.min(29,forward))**2*.09;
        if(g.offset>14&&d(g.cue,g.line[0])>1.2)score+=25;
        if(g.offset<6&&forward>3&&d(g.cue,g.line[0])<2)score+=18;
        if(line>profile.ribbon+.001)score+=100_000;
        checks++;
      }
    }
    score/=Math.max(1,checks);
    // Keep an explicit hysteresis band between lateral adjustment and
    // "return to route" thresholds; this is a design constraint, not telemetry.
    score+=.084*(profile.reconnect-12)**2;
    result.push({profile,score:+score.toFixed(7),checks});
  }
  result.sort((a,b)=>a.score-b.score);
  expect(result).toHaveLength(1000);
  expect(new Set(result.map(x=>JSON.stringify(x.profile))).size).toBe(1000);
  expect(result.every(x=>x.checks>100&&Number.isFinite(x.score))).toBe(true);
  if(process.env.DAWN_NAV_REPORT) {
    writeFileSync(process.env.DAWN_NAV_REPORT,JSON.stringify({runs:result.length,
      note:"Heuristic evaluation of distinct navigation settings; not played sessions or shipped features.",
      generatedPaths:paths.length, sampledPositions:examples.length, winner:result[0],best:result.slice(0,10)},null,2)+"\n");
  }
  if(process.env.DAWN_NAV_DRAFT!=="1")expect(cityGuide).toEqual(result[0].profile);
},45000);

test("the direction cue reconnects off the route and never extends past the goal",()=>{
  const points=[{x:0,z:0},{x:20,z:0},{x:20,z:23}];
  const a=localGuide(points,{x:6,z:-1});
  expect(a.cue?.x).toBeGreaterThan(6);
  expect(a.line[0]).toEqual({x:6,z:0});
  expect(localGuide(points,{x:-19,z:5}).cue).toEqual(points[0]);
  expect(localGuide(points,{x:20,z:22}).cue).toEqual(points[2]);
  // Near-route adjustment does not prematurely pull the cue back; a truly
  // off-route player sees the nearest reconnect point, not a forward shortcut.
  const adjusting=localGuide(points,{x:6,z:-11});
  expect(adjusting.offset).toBe(11);
  expect(adjusting.cue).toEqual({x:17.5,z:0});
  expect(localGuide(points,{x:6,z:-13}).cue).toEqual({x:6,z:0});
  expect(walk(adjusting.line)).toBeCloseTo(cityGuide.ribbon,6);
  // A repeated intersection must not jump to its later route visit.
  const loop=[{x:0,z:0},{x:20,z:0},{x:20,z:20},{x:0,z:20},{x:0,z:0},{x:-20,z:0}];
  const crossing=localGuide(loop,{x:0,z:0});
  expect(crossing.cue).toEqual({x:11.5,z:0});
  expect(walk(crossing.line)).toBeCloseTo(cityGuide.ribbon,6);
});
