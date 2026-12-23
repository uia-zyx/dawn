import {expect,test,vi} from "vitest";
// Exercise the real world-update and eviction paths with stub GPU resources.
// Collision/terrain generation is deliberately not substituted: all test
// chunks already exist, and any unexpected generation fails the test.
vi.mock("../src/engine/render",()=>({camera:{orthoRight:12,orthoTop:10},lowPower:true,VoxelBatch:class{constructor(){throw Error("unexpected voxel rebuild");}}}));
vi.mock("../src/engine/landscape",()=>({landscape:()=>{throw Error("unexpected landscape rebuild");},syncStoneMeshes:()=>{throw Error("unexpected stone rebuild");}}));
vi.mock("../src/engine/water",()=>({surface:()=>{throw Error("unexpected water rebuild");}}));
vi.mock("../src/engine/plantLayer",()=>({disposePlants:()=>{},plantVisibility:()=>{},rebuildPlants:()=>{throw Error("unexpected plant rebuild");}}));
vi.mock("../src/engine/doorView",()=>({drawDoorFrame:()=>{}}));
vi.mock("../src/systems/vehicles",()=>({createCar:()=>{throw Error("unexpected generated vehicle");}}));
import {chunks,resetWorldChunks,updateWorld,worldStreamStats} from "../src/engine/world";
import {world} from "../src/engine/state";
import {heights,generate} from "../src/engine/region";
import {approachingChunks} from "../src/config/chunkPrefetch";
import type {Car,Chunk} from "../src/engine/types";
function make(cx:number,cz:number,visualReady:boolean){
 const key=`${cx},${cz}`,x0=cx*32,z0=cz*32;
 const chunk:Chunk={key,x0,z0,visualReady,objects:[],ground:[],groundSamples:[],corners:[],dirty:false,tiles:[]};
 chunks.set(key,chunk);heights.set(`${x0+16},${z0+16}`,cx+cz+4);return chunk;
}
function initialize(x:number,z:number,vx:number,vz:number){
 resetWorldChunks();generate("dawn");world.player.x=x;world.player.z=z;
 world.player.car={vx,vz,x,z} as Car;world.elapsed=10;world.drops=[];world.episode=null;
 const cx=Math.floor(x/32),cz=Math.floor(z/32);
 for(let a=cx-1;a<=cx+1;a++)for(let b=cz-1;b<=cz+1;b++)make(a,b,true);
 updateWorld(false,false,true);
 expect(chunks.size).toBe(9);
}
function move(x:number,z:number){world.player.x=x;world.player.z=z;world.player.car!.x=x;world.player.car!.z=z;world.elapsed+=.2;updateWorld(false,false,true);}
function clean(){resetWorldChunks();world.player.car=null;}

test("real updateWorld retains the exact prepared chunk objects across two diagonal collision boundaries",()=>{
 initialize(30,26,10,10);try{
  const prepared=approachingChunks(30,26,10,10).map(p=>make(p.x,p.z,false));
  const final=prepared.filter(c=>c.z0===64);
  expect(final.map(c=>c.key).sort()).toEqual(["0,2","1,2","2,2"]);
  move(32.1,28.1);
  expect(final.every(c=>chunks.get(c.key)===c)).toBe(true);
  expect(final.every(c=>heights.has(`${c.x0+16},${c.z0+16}`))).toBe(true);
  expect(chunks.size).toBeLessThanOrEqual(15);
  move(36.1,32.1);
  expect(final.every(c=>chunks.get(c.key)===c)).toBe(true);
  expect(worldStreamStats().collisionLoads).toBe(0);
  expect(chunks.size).toBe(9);
 }finally{clean();}
},60_000);

test("real updateWorld frees obsolete unpainted predictions on steering but does not churn at rest",()=>{
 initialize(30,16,10,0);try{
  const old=approachingChunks(30,16,10,0).map(p=>make(p.x,p.z,false));
  expect(old.length).toBe(3);
  world.player.car!.vx=0;world.player.car!.vz=0;world.elapsed+=.25;
  updateWorld(false,true);
  expect(old.every(c=>chunks.get(c.key)===c)).toBe(true);
  expect(worldStreamStats().speculativeLoads).toBe(0);
  world.player.car!.vz=10;world.elapsed+=.25;
  updateWorld(false,false);
  expect(old.every(c=>!chunks.has(c.key))).toBe(true);
  expect(old.every(c=>!heights.has(`${c.x0+16},${c.z0+16}`))).toBe(true);
  expect(chunks.size).toBe(9);
 }finally{clean();}
},60_000);
