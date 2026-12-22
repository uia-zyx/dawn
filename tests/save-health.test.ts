import {expect,test} from "vitest";
import {parseSave,schema} from "../src/config/save";
import {weapons} from "../src/config/weapons";
const body={x:0,z:0,angle:0,hp:100,step:0};
const car={...body,hp:160,maxHp:160,color:0,speed:0,vx:0,vz:0,hitCD:0,fuel:100};
const snapshot=()=>({
  player:{...body,car:0,stamina:100,meds:2,invincible:0},
  cars:[car],journey:{version:1,choices:[],stage:1,walked:321,driven:500000},
  people:[],choices:[],ending:"",weapons:weapons.map(w=>[w.ammo,Number.isFinite(w.reserve)?w.reserve:null]),
  currentWeapon:0,elapsed:56,dayTime:15,kills:0,wave:1,waveTime:0,weatherIndex:0,weatherTime:0,
  generated:[],destroyed:[],collected:[],zombies:[],drops:[],
  pet:{x:1,z:2,name:"Барс",hp:61,angle:0,step:3,waiting:true},
});
test("legacy saves keep existing pets, story and accessible vehicle references",()=>{
  const save=schema.parse(snapshot());
  expect(save.version).toBe(2);
  expect(save.player.car).toBe(0);
  expect(save.journey.driven).toBe(500000);
  expect(save.pet).toMatchObject({name:"Барс",hp:61,waiting:true});
});
test("unsafe health, stamina and vehicle references are normalized safely",()=>{
  for(const index of [-20,.3,1e15,3]){
    const s=snapshot();s.player={...s.player,car:index,stamina:-50,hp:9999};
    s.cars=[{...car,hp:9999}];
    const repaired=schema.parse(s);
    expect(repaired.player).toMatchObject({stamina:0,hp:100,car:-1});
    expect(repaired.cars[0].hp).toBe(160);
  }
  expect(schema.parse({...snapshot(),cars:[{...car,hp:-23}]}).player.car).toBe(-1);
  expect(schema.safeParse({...snapshot(),player:{...snapshot().player,x:1e9}}).success).toBe(false);
  expect(schema.safeParse({...snapshot(),cars:Array(60001).fill(car)}).success).toBe(false);
});

test("v1 migration restores three-slot weapons and leaves the supplied legacy object untouched",()=>{
  const base=snapshot();
  const old={...base,version:1,weapons:base.weapons.slice(0,3),generated:["old"]};
  const fixed=parseSave(old);
  expect(fixed.version).toBe(2);
  expect(fixed.weapons).toHaveLength(weapons.length);
  expect(fixed.generated).toEqual([]);
  expect(fixed.cars[0]).toMatchObject({fuel:100});
  expect(old.weapons).toHaveLength(3);
  expect(old.generated).toEqual(["old"]);
});
