import {expect,test} from "vitest";
import {avenues,direction,greenLight,joinLanes,junctionPhase,laneAt} from "../src/engine/cityRoutes";
test("city traffic has two separate lanes and follows connected street turns",()=>{
  const north={x:0,z:-50}, node={x:0,z:0}, east={x:50,z:0};
  const graph=avenues([{a:north,b:node,main:true},{a:node,b:east,main:false}]);
  const entering=direction(north,node,true), reverse=direction(node,north,true), exit=direction(node,east,false);
  expect(graph.all).toHaveLength(4);
  expect(graph.byNode.get("0,0")).toEqual([reverse,exit]);
  expect(laneAt(entering,25,1.75)).toEqual({x:1.75,z:-25});
  expect(laneAt(reverse,25,1.75)).toEqual({x:-1.75,z:-25});
  expect(joinLanes(entering,exit,0,1.75,4.7)).toEqual(laneAt(entering,45.3,1.75));
  expect(joinLanes(entering,exit,1,1.75,4.7)).toEqual(laneAt(exit,4.7,1.75));
  const middle=joinLanes(entering,exit,.5,1.75,4.7);
  expect(middle.x).toBeGreaterThan(0);
  expect(middle.z).toBeLessThan(0);
});
test("crossing phases never give two perpendicular lanes a green at once",()=>{
  const p={x:-99,z:-76};
  const east=direction({x:-149,z:-76},p,true),north=direction({x:-99,z:-26},p,true);
  const phases=new Set<string>();
  for(let t=0;t<48;t+=.25){
    expect(greenLight(east,t)&&greenLight(north,t)).toBe(false);
    phases.add(junctionPhase(p,t));
  }
  expect(phases).toEqual(new Set(["x","z","all-red"]));
});

test("short authored street turns have continuous endpoints instead of overshooting",()=>{
  const a=direction({x:0,z:0},{x:9,z:0},false), b=direction({x:9,z:0},{x:9,z:6},false);
  expect(joinLanes(a,b,0,1.75,4.7)).toEqual(laneAt(a,9-9*.43,1.75));
  expect(joinLanes(a,b,1,1.75,4.7)).toEqual(laneAt(b,6*.43,1.75));
});
