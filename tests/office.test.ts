import {expect,test} from "vitest";
import {officeAnswer,officeAttempts,officeStops} from "../src/config/office";
import {generate,roadDistance,shore} from "../src/engine/region";
import {episodeMap,planEpisode} from "../src/engine/episodeLayout";

test("the day has nine actual tasks and twenty checked interactions, not a holding timer",()=>{
  expect(officeStops).toHaveLength(9);
  expect(officeAttempts).toBe(20);
  expect(new Set(officeStops.map(s=>s.block)).size).toBe(3);
  const modes=new Set<string>();
  for(const stop of officeStops)for(const task of stop.actions){
    modes.add(task.mode);
    expect(officeAnswer(task,task.solution)).toBe(true);
    expect(officeAnswer(task,[])).toBe(false);
    expect(officeAnswer(task,["_"])).toBe(false);
    expect(task.solution.every(answer => task.options.includes(answer))).toBe(true);
    if(task.mode==="evidence"){
      expect(new Set(task.options).size).toBeGreaterThanOrEqual(3);
      for(const decoy of task.options.filter(x=>!task.solution.includes(x))) expect(officeAnswer(task,[decoy])).toBe(false);
    }
    if(task.mode==="sequence")expect(officeAnswer(task,[...task.solution].reverse())).toBe(false);
  }
  expect(modes).toEqual(new Set(["select","sequence","evidence"]));
});
test("the peaceful itinerary crosses a connected city and takes meaningful travel",()=>{
  for(const seed of ["dawn","winter","Лесогорск","signal","office-5"]){
    generate(seed);
    planEpisode(seed);
    const day=episodeMap!.office;
    expect(day.stops).toHaveLength(9);
    expect(day.sites.map(s=>s.landmark).filter(x=>x==="office").length).toBeGreaterThanOrEqual(1);
    expect(day.meters).toBeGreaterThan(2400);
    expect(day.meters).toBeLessThan(9500);
    for(const s of day.stops)expect(shore(s.x,s.z)).toBeGreaterThan(0);
    for(const s of day.stops){
      expect(s.path.length).toBeGreaterThan(1);
      const points=s.path.slice(4,-4);
      expect(points.filter(p=>shore(p.x,p.z)<0&&roadDistance(p.x,p.z)>4).length).toBeLessThan(4);
    }
    console.log("office itinerary",seed,Math.round(day.meters),"m");
  }
},20000);
