import { expect,test } from "vitest";
import { habitat } from "../src/engine/biomes";
import { route } from "../src/config/route";
import { planEpisode, introCampGround } from "../src/engine/episodeLayout";
import { generate, shore, sites, terrain } from "../src/engine/region";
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

test("the saved camp moves into a dry mountain basin without shifting the story coordinates",()=>{
  for(const seed of ["dawn","winter","north","Аврора","6","bridge","holiday"]){
    generate(seed);
    const old=planEpisode(seed);
    expect(terrain(old.center.x,old.center.z).massif).toBeUndefined();
    const camp=planEpisode(seed,true);
    expect(camp.goals).toEqual(old.goals);
    expect(camp.refuge).toEqual(old.refuge);
    expect(camp.center).toEqual(old.center);
    const ground=terrain(camp.center.x,camp.center.z);
    expect(ground.massif).toBe("Ущелье Каменный Лог");
    expect(habitat(ground)).not.toBe("snow");
    expect(terrain(camp.goals[4].x,camp.goals[4].z).surface).toBeUndefined();
    const {x,z}=camp.center;
    let rim=0;
    for(let i=0;i<32;i++){
      const a=i/32*Math.PI*2;
      for(const r of [65,90,120,145])rim=Math.max(rim,terrain(x+Math.cos(a)*r,z+Math.sin(a)*r).h);
    }
    expect(rim).toBeGreaterThan(32);
    const way=[{x,z:z+23},camp.goals[4],camp.goals[5],route[0]];
    for(let i=1;i<way.length;i++)for(let f=0;f<=1;f+=.04){
      const a=way[i-1],b=way[i];
      const p=terrain(a.x+(b.x-a.x)*f,a.z+(b.z-a.z)*f);
      expect(p.edge).toBeGreaterThanOrEqual(0);
      expect(p.h).toBeLessThan(5);
      expect(habitat(p)).not.toBe("snow");
    }
  }
},16000);
