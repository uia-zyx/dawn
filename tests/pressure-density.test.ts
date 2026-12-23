import {describe,expect,it} from "vitest";
import {fillPressure,pressureBand,pressureCandidateAllowed,pressureCapacity,pressureCount,pressureLocalLimit,type Pressure} from "../src/config/pressure";
import {sample,seedKey} from "../src/engine/scenery";
import type {Habitat} from "../src/engine/biomes";
import {world} from "../src/engine/state";
import {resting,restoreHorde,streamHorde} from "../src/systems/persistence";
import type {Zombie} from "../src/engine/types";
import {writeFileSync} from "node:fs";

const bands=["quiet","roaming","dense","hotspot"] as const;
const legacyBand=(seed:number,a:number,b:number,biome:Habitat,urban:boolean):Pressure=>{
  const x=sample(seed,a,b,199)+(urban?.21:0)+(biome==="marsh"?-.08:biome==="snow"?-.22:0);
  return x>.95?"hotspot":x>.69?"dense":x>.33?"roaming":"quiet";
};
const legacyCount=(band:Pressure,r:number)=>{
  const [min,max]=({quiet:[0,2],roaming:[3,5],dense:[6,9],hotspot:[12,17]})[band];
  return min+Math.floor(Math.min(.999999,Math.max(0,r))*(max-min+1));
};

describe("sparse biome pressure",()=>{
  it("lowers average seeded populations across four worlds, especially forests",()=>{
    const contexts=[{biome:"forest",urban:false},{biome:"open",urban:false},
      {biome:"open",urban:true},{biome:"marsh",urban:false},{biome:"snow",urban:false}] as const;
    const rows=[];
    for(const text of ["dawn","winter","north","Аврора"])for(const {biome,urban} of contexts){
      const seed=seedKey(text),frequencies=Object.fromEntries(bands.map(b=>[b,0])) as Record<Pressure,number>;
      let before=0,after=0,empty=0,count=0;
      for(let a=-32;a<32;a++)for(let b=-32;b<32;b++){
        const r=sample(seed,a,b,155),band=pressureBand(seed,a,b,biome,urban);
        const old=legacyCount(legacyBand(seed,a,b,biome,urban),r),next=pressureCount(band,r,biome,urban);
        count++;before+=old;after+=next;empty+=Number(next===0);frequencies[band]++;
        expect(next).toBeLessThan(pressureCapacity(biome,urban));
      }
      const ratio=after/before;
      expect(ratio).toBeLessThan(urban?.77:biome==="forest"?.17:.67);
      if(biome==="forest"){
        expect(empty/count).toBeGreaterThan(.73);
        expect(frequencies.hotspot/count).toBeLessThan(.02);
      }
      rows.push({seed:text,biome,urban,cells:count,before:before/count,after:after/count,empty:empty/count,frequencies});
    }
    expect(pressureCapacity("forest")).toBeLessThan(pressureCapacity("open"));
    expect(pressureCapacity("open")).toBeLessThanOrEqual(pressureLocalLimit);
    if(process.env.DAWN_DENSITY_REPORT)writeFileSync(process.env.DAWN_DENSITY_REPORT,JSON.stringify(rows,null,2));
  });
  it("keeps forest targets from inheriting a full urban cohort",()=>{
    const attempted=Array.from({length:112},(_,slot)=>slot);
    expect(attempted.filter(n=>pressureCandidateAllowed("open",true,"forest",false,n))).toEqual([0,1,2]);
    expect(attempted.every(n=>pressureCandidateAllowed("forest",false,"forest",false,n))).toBe(true);
    expect(attempted.every(n=>pressureCandidateAllowed("open",true,"forest",true,n))).toBe(true);
  });
  it("closes old partial cohorts without resurrecting survivors or filling reduced quotas",()=>{
    const token="pressure:5:-8",records=new Set([token+"/0",token+"/1",token+"/9"]);
    expect(fillPressure(records,token,1,2,112,()=>{throw Error("must not spawn");})).toBe(0);
    expect([...records]).toEqual([token]);
    expect(fillPressure(records,token,10,2,112,()=>true)).toBe(0);
    const empty=new Set<string>();
    expect(fillPressure(empty,token,0,0,112,()=>true)).toBe(0);
    expect(empty.has(token)).toBe(true);
  });
  it("preserves old active enemies and wakes archived enemies only up to the forest cap",()=>{
    const originalPlayer={...world.player},originalZombies=world.zombies,originalResting=resting();
    const make=(i:number):Zombie=>({x:i,z:0,angle:0,hp:19,step:2,type:"runner",flash:0,speed:3,
      radius:.4,attack:0,kx:0,kz:0,dead:false});
    try{
      world.player.x=0;world.player.z=0;
      world.zombies=Array.from({length:8},(_,i)=>make(i));
      restoreHorde(Array.from({length:12},(_,i)=>make(9+i)));
      streamHorde(pressureCapacity("forest"));
      expect(world.zombies).toHaveLength(8);
      expect(resting()).toHaveLength(12);
      world.zombies=[];
      streamHorde(pressureCapacity("forest"));
      expect(world.zombies).toHaveLength(6);
      expect(world.zombies.every(z=>z.hp===19)).toBe(true);
      expect(resting()).toHaveLength(6);
    }finally{
      world.player=originalPlayer;world.zombies=originalZombies;restoreHorde(originalResting);
    }
  });
});
