import { describe, expect, test } from "vitest";
import { expeditionFuelPerMeter, initialJourney, lengthBetween, formatDistance,
  nextRoadPoint, optionsForEnding, planExpedition, sectorSize } from "../src/config/expedition";
import { chapters, story } from "../src/config/expeditionStory";
import { generate, expandAround, loadedSectors, pruneRegion, roadDistance, sites,
  roads, expedition } from "../src/engine/region";
import { sequence } from "../src/config/film";
import { route } from "../src/config/route";

describe("continental campaign",()=>{
  test("three authored chapters and physical shortest stop-to-stop distances above 500 km",()=>{
    expect(chapters).toHaveLength(3);
    expect(story.map(e=>e.length)).toEqual([24,24,24]);
    let min=Infinity, max=0;
    for(const seed of ["dawn","winter","siberia","route-test","Североречье","0",...Array.from({length:44},(_,i)=>"sector"+i)]){
      const start={x:-140,z:-54};
      const plan=planExpedition(seed,start);
      expect(plan).toHaveLength(72);
      expect(new Set(plan.map(m=>m.title)).size).toBe(72);
      const direct=plan.reduce((sum,m)=>sum+m.lowerBound,0);
      expect(direct).toBeGreaterThan(1010000);
      expect(plan.at(-1)!.cumulative).toBeGreaterThan(direct);
      expect(new Set(plan.map(m=>m.x+","+m.z)).size).toBe(72);
      for(const row of plan){
        expect(row.distance).toBeLessThan(16000);
        expect(row.distance*expeditionFuelPerMeter).toBeLessThan(94);
        expect(row.stops.at(-1)).toMatchObject({x:row.x,z:row.z});
      }
      min=Math.min(min,direct); max=Math.max(max,plan.at(-1)!.cumulative);
    }
    console.log("50 seeds: shortest compulsory lower bound",formatDistance(min),"; longest planned road",formatDistance(max));
  });
  test("persistent scene branches and final channels",()=>{
    const all=Array<boolean>(13).fill(true), none=all.map(()=>false);
    const j=initialJourney();
    expect(optionsForEnding(all,j,0)).toEqual(["Тишина","Наследие"]);
    j.choices=Array<boolean>(72).fill(true);
    expect(optionsForEnding(all,j,3)).toEqual(["Тишина","Бумажные звёзды","Новый рассвет","Последний поезд"]);
    j.choices.fill(false);
    expect(optionsForEnding(none,j,0)).toEqual(["Тишина","Наследие","Один среди мёртвых"]);
    expect([20,21,22].map(ch=>sequence(ch,[],"")[0][1])).toEqual(chapters.map((c,i)=>"ГЛАВА "+["I","II","III"][i]+" / "+c.title.toUpperCase()));
  });
  test("actual procedural road, revisits and sector storage away from origin",()=>{
    generate("dawn");
    const plan=expedition.slice();
    const march=plan.slice(0,6).concat(plan[35],plan[47],plan[71]);
    const snapshot=[];
    for(const row of march){
      // Check points from different arterial segments and all local objectives.
      const checks=[row.trail[22], row.trail[53], row.trail[75],...row.stops];
      for(const p of checks){
        expandAround(p);
        pruneRegion(p);
        expect(roadDistance(p.x,p.z)).toBeLessThan(1.35);
        expect(loadedSectors()).toBeLessThanOrEqual(25);
        expect(roads.length).toBeLessThan(600000);
      }
      snapshot.push(sites.filter(s=>lengthBetween(row,s)<200).map(s=>s.name+":"+s.x+":"+s.z).sort());
    }
    expect(Math.abs(plan[71].x)).toBeGreaterThan(390000);
    expandAround(plan[0]);pruneRegion(plan[0]);
    expect(sites.filter(s=>lengthBetween(plan[0],s)<200).map(s=>s.name+":"+s.x+":"+s.z).sort()).toEqual(snapshot[0]);
    const from = plan[0].trail[12];
    const next=nextRoadPoint(plan[0].trail,from,270);
    expect(lengthBetween(from,next)).toBeGreaterThan(170);
    expect(lengthBetween(from,next)).toBeLessThanOrEqual(271);
    const original=route.slice(1).reduce((sum,p,i)=>sum+lengthBetween(route[i],p),0);
    console.log("seed dawn: old",original.toFixed(1),"m; expedition",plan.at(-1)!.cumulative.toFixed(1),"m; sector width",sectorSize);
  },30000);
});
