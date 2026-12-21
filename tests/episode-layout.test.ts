import { expect,test } from "vitest";
import { planEpisode, introCampGround } from "../src/engine/episodeLayout";
import { generate, shore, sites } from "../src/engine/region";
import { episodeActive, peaceful } from "../src/config/episode";

test("the city is peaceful until after the accident, while old saves bypass the opening",()=>{
  expect([0,1,2,3,4,5,6].map(step=>peaceful({step}))).toEqual([true,true,false,false,false,false,false]);
  expect(episodeActive(null)).toBe(false);
  expect(episodeActive({step:6})).toBe(false);
});
test("different worlds have a walkable town route, a dry large camp and an actual outside clue",()=>{
  for(const seed of ["dawn","winter","north","Аврора","6","bridge","holiday"]){
    generate(seed);
    const plan=planEpisode(seed);
    expect(plan.goals).toHaveLength(6);
    expect(plan.city.length).toBeGreaterThan(5);
    expect(plan.camp.filter(a=>a.patient).length).toBeGreaterThanOrEqual(4);
    expect(plan.props.filter(p=>p.type==="storyTentTop")).toHaveLength(5);
    expect(plan.props.filter(p=>p.type==="storyHatch")).toHaveLength(1);
    expect(plan.goals[4].z-plan.center.z).toBeGreaterThan(25);
    for(const goal of plan.goals)expect(shore(goal.x,goal.z)).toBeGreaterThan(-.2);
    expect(introCampGround(plan.refuge.x,plan.refuge.z)).toBe(1);
    expect(sites.filter(s=>s.kind>=14&&Math.hypot(s.x,s.z)<610).length).toBeGreaterThan(12);
  }
},16000);
