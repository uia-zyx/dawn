import {expect,test,vi} from "vitest";
import {weapons} from "../src/config/weapons";
import {clearPickup,getPickup} from "../src/systems/lootFeedback";
import {updateDrops} from "../src/systems/drops";

const runtime=vi.hoisted(()=>({
  world:{floor:1,player:{x:0,z:0,meds:2},supplies:{parts:1},drops:[
    {x:0,z:0,type:"med",life:120,id:"med"},
    {x:0,z:0,type:"parts",life:120,id:"parts"},
    {x:0,z:0,type:"ammo",life:120,id:"ammo"},
    {x:20,z:0,type:"parts",life:120,id:"far"},
  ]},
  collected:new Set<string>(),sound:vi.fn(),notify:vi.fn()
}));
vi.mock("../src/engine/state",()=>({world:runtime.world}));
vi.mock("../src/engine/world",()=>({collected:runtime.collected}));
vi.mock("../src/systems/audio",()=>({sound:runtime.sound}));
vi.mock("../src/systems/hud",()=>({notify:runtime.notify}));

test("actual pickup step yields every taken item and never displays distant loot",()=>{
  clearPickup();
  const before=weapons.map(w=>w.reserve);
  try{
    updateDrops(1/60);
    expect(runtime.world.player.meds).toBe(3);
    expect(runtime.world.supplies.parts).toBe(2);
    expect(runtime.world.drops.map(d=>d.id)).toEqual(["far"]);
    expect([...runtime.collected].sort()).toEqual(["ammo","med","parts"]);
    expect(weapons[1].reserve).toBe(before[1]+30);
    expect(getPickup()?.items).toEqual([
      {id:"ammo",count:30},{id:"shotgunAmmo",count:8},{id:"rifleAmmo",count:4},{id:"arrows",count:4},{id:"bolts",count:4},
      {id:"parts",count:1},{id:"med",count:1},
    ]);
  }finally{weapons.forEach((w,i)=>w.reserve=before[i]);clearPickup();}
});
