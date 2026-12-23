import {expect,test} from "vitest";
import {ShaderWarmupBudget} from "../src/config/shaderWarmupBudget";
test("one shader work item is checked per frame and completed work is disposed",()=>{
 const calls:string[]=[];
 let tick=0;
 const run=new ShaderWarmupBudget("game",[
  {name:"earth",ready:()=>{calls.push("earth");return ++tick===2;},dispose:()=>calls.push("dispose-earth")},
  {name:"rain",ready:()=>{calls.push("rain");return true;},dispose:()=>calls.push("dispose-rain")}
 ]);
 expect(run.step(0).completed).toBe(0);
 expect(run.step(16).completed).toBe(1);
 expect(calls).toEqual(["earth","earth","dispose-earth"]);
 expect(run.step(32)).toMatchObject({total:2,completed:2,failed:0,done:true});
 expect(run.step(48).done).toBe(true);
 expect(calls).toEqual(["earth","earth","dispose-earth","rain","dispose-rain"]);
});
test("stuck or failed compilation cannot block navigation forever",()=>{
 let disposed=0;
 const run=new ShaderWarmupBudget("game",[
  {name:"stuck",ready:()=>false,dispose:()=>disposed++},
  {name:"bad",ready:()=>{throw Error();},dispose:()=>disposed++},
  {name:"unstarted",ready:()=>false,dispose:()=>disposed++}
 ],100,60);
 run.step(0);
 expect(run.step(60)).toMatchObject({failed:1,done:false});
 expect(run.step(61)).toMatchObject({failed:2});
 expect(run.step(100)).toMatchObject({failed:3,done:true,failedNames:["stuck","bad","unstarted"]});
 expect(disposed).toBe(3);
});

test("skipping a camera warm-up disposes unfinished resources exactly once",()=>{
 let disposed=0;
 const jobs=[{name:"one",ready:()=>false,dispose:()=>disposed++},{name:"two",ready:()=>true,dispose:()=>disposed++}];
 const run=new ShaderWarmupBudget("film",jobs);
 run.step(0);run.cancel();run.cancel();
 expect(disposed).toBe(2);expect(run.step(30).done).toBe(true);
});
