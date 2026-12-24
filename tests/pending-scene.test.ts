import {expect,test} from "vitest";
import {pendingSceneFor, readPendingScene, sceneDestination} from "../src/config/pendingScene";
import {chapterSize, expeditionLength} from "../src/config/expedition";
import {route} from "../src/config/route";
import {schema} from "../src/config/save";
import {weapons} from "../src/config/weapons";
const choices=(n:number)=>Array<boolean>(n).fill(true);
const progress=(n=0,r=0,episode:null|{step:number}=null,ending="")=>({episode,choices:choices(n),journey:{choices:choices(r)},ending});
const full=route.length-1;
test("all authored pending films are bound to their own milestone, not arbitrary progress",()=>{
  const fixtures=[ [0,progress(),"prologue:0"],[4,progress(4),"prologue:4"],[8,progress(8),"prologue:8"],[11,progress(11),"prologue:11"],[20,progress(full),"prologue:"+full],[21,progress(full,chapterSize),"expedition:"+chapterSize],[22,progress(full,2*chapterSize),"expedition:"+2*chapterSize],[31,progress(0,0,{step:2}),"episode:2"],[32,progress(0,0,{step:2}),"episode:2"],[14,progress(full,expeditionLength,null,"Сеть"),"ending:Сеть"]] as const;
  for(const [id,p,mark] of fixtures){
    expect(pendingSceneFor(id,p)).toEqual({id,mark});
    expect(readPendingScene(JSON.parse(JSON.stringify({id,mark})),p)).toEqual({id,mark});
    expect(readPendingScene({id,mark:"wrong"},p)).toBeUndefined();
    expect(readPendingScene({id:99,mark},p)).toBeUndefined();
    expect(readPendingScene({id,mark},progress(full,1))).toBeUndefined();
  }
  expect(sceneDestination(31)).toBe("game");
  expect(sceneDestination(22)).toBe("journal");
});
test("save schema keeps a valid queued film and drops malformed or stale fields without rejecting the save",()=>{
  const base={...progress(0,0,{step:2}),player:{x:1,z:2,hp:82,step:0,angle:0,stamina:100,meds:1,car:-1,invincible:2},cars:[],weapons:weapons.map(w=>[w.ammo,Number.isFinite(w.reserve)?w.reserve:null]),currentWeapon:0,elapsed:20,dayTime:8.85,kills:0,wave:0,waveTime:0,weatherIndex:0,weatherTime:400,generated:[],destroyed:[],collected:[],people:[],zombies:[],drops:[],journey:{version:1,choices:[],stage:0,walked:0,driven:0}};
  const marker={id:31,mark:"episode:2"};
  expect(schema.parse({...base,pendingScene:marker}).pendingScene).toEqual(marker);
  for(const invalid of [undefined,null,42,"film",[],{id:31,mark:"episode:3"},{id:21,mark:"episode:2"},{id:999,mark:"episode:2"}]){
    const s=schema.parse({...base,pendingScene:invalid});
    expect(s.pendingScene).toBeUndefined();expect(s.player.hp).toBe(82);expect(s.episode?.step).toBe(2);
  }
  expect(schema.parse({...base,episode:{step:3},pendingScene:marker}).pendingScene).toBeUndefined();
});
