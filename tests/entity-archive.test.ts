import {expect,test} from "vitest";
import {EntityArchive} from "../src/engine/entityArchive";
import { parkedCars,parkedPeople,streamEntities,resetEntityStream,entityStreamStats } from "../src/systems/entityStream";
import { world } from "../src/engine/state";
import type { Car,Survivor } from "../src/engine/types";
test("500 km of distant records do not add active collision or NPC work, and changed entities return",()=>{
  world.player.x=0;world.player.z=0;world.player.car=null;
  world.cars=[];world.people=[];
  resetEntityStream();
  for(let i=0;i<5000;i++){
    world.player.x=i*100;
    world.cars.push({x:i*100,z:0,hp:23,fuel:47} as Car);
    world.people.push({x:i*100,z:6,id:100000+i,hp:18,hostile:true} as Survivor);
    streamEntities(true);
    expect(world.cars.length).toBeLessThan(3);
    expect(world.people.length).toBeLessThan(3);
  }
  expect(entityStreamStats()).toMatchObject({cars:1,people:1,parkedCars:4999,parkedPeople:4999});
  world.player.x=0;streamEntities(true);
  expect(world.cars[0]).toMatchObject({x:0,hp:23,fuel:47});
  expect(world.people[0]).toMatchObject({id:100000,hp:18,hostile:true});
  expect(parkedCars.size+parkedPeople.size+world.cars.length+world.people.length).toBe(10000);
});
test("journal dirty cells are exact and include deletion tombstones",()=>{
  const ix=new EntityArchive<{x:number;z:number;hp:number}>();
  ix.archive({x:-64,z:31,hp:17});ix.archive({x:191,z:0,hp:0});
  expect(ix.dirty()).toEqual(["-1,0","2,0"]);
  ix.markClean();
  expect(ix.takeNear({x:191,z:0},8)).toEqual([{x:191,z:0,hp:0}]);
  expect(ix.dirty()).toEqual(["2,0"]);
  expect(ix.cell("2,0")).toEqual([]);
  expect(ix.takeNear({x:0,z:0},70,true)).toEqual([]);
  expect(ix.takeNear({x:-64,z:30},5,true)[0].hp).toBe(17);
});
