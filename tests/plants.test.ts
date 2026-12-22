import { expect,test } from "vitest";
import { budgetGrass, crownDesign, plantBudget, plantTile, type PlantTile, type RankedPlant } from "../src/engine/plantDesign";
import { sample, seedKey } from "../src/engine/scenery";
test("foliage is seeded, textured by species, and changes shape with biome",()=>{
  const seed=seedKey("dawn");
  const a=crownDesign(seed,-15.5,89.5,2,false,false,false);
  const wet=crownDesign(seed,-15.5,89.5,2,false,true,false);
  const pine=crownDesign(seed,-15.5,89.5,2,true,false,false);
  expect(a).toEqual(crownDesign(seed,-15.5,89.5,2,false,false,false));
  expect(wet).not.toEqual(a);
  expect(a.cards.every(c=>c.tile===plantTile.broadleaf)).toBe(true);
  expect(pine.cards.every(c=>c.tile===plantTile.needle)).toBe(true);
  expect(a.cards.some(c=>c.y-2>a.height*.85)).toBe(true);
});
test("trees and grass have geometry caps below the replaced primitives",()=>{
  for(let n=0;n<36;n++) for(const pine of [false,true]) {
    const params=[seedKey("ridge"+n),n*.7,-n*3.1,0,pine,!!(n%2)] as const;
    const high=crownDesign(...params,false), low=crownDesign(...params,true);
    expect(high.cards.length).toBeLessThanOrEqual(plantBudget.crownCards);
    expect(low.cards.length).toBeLessThanOrEqual(plantBudget.crownCardsLow);
    expect(low.cards.length).toBeLessThan(high.cards.length);
    expect(high.cards.every(c=>c.width>0&&c.height>0)).toBe(true);
  }
  expect(plantBudget.grassCards*2).toBeLessThan(5500);
  expect(plantBudget.grassCardsLow*2).toBeLessThan(1800);
});

test("thick ground cover does not exceed the mesh budget or stop at a chunk row",()=>{
  const seed=seedKey("dense-grass");
  const layer=(tile:PlantTile,lane:number):RankedPlant[]=>Array.from({length:1024},(_,i)=>{
    const x=i%32,z=Math.floor(i/32);
    return {rank:sample(seed,x,z,lane),card:{x,y:.1,z,width:1,height:1,
      rotation:0,tilt:.15,tint:0x7d954c,tile}};
  });
  for(const low of [true,false]){
    const all=budgetGrass(layer(plantTile.meadow,55),layer(plantTile.grass,66),low);
    expect(all.length).toBe(low?plantBudget.grassCardsLow:plantBudget.grassCards);
    const mats=all.filter(p=>p.tile===plantTile.meadow);
    expect(mats.length/all.length).toBeGreaterThan(.61);
    for(let stripe=0;stripe<4;stripe++)
      expect(mats.filter(c=>Math.floor(c.z/8)===stripe).length).toBeGreaterThan(80);
  }
  const field=budgetGrass([],layer(plantTile.wheat,41),true);
  expect(field.length).toBe(plantBudget.grassCardsLow);
  expect(field.every(p=>p.tile===plantTile.wheat)).toBe(true);
});

test("species have deterministic curved canopy, bark and bounded tree geometry",()=>{
  const seed=seedKey("woodland");
  const species=new Set<string>();
  for(let i=0;i<36;i++) {
    for(const pine of [true,false]){
      const full=crownDesign(seed,i*.87,-i*1.41,7,pine,false,false);
      const old=crownDesign(seed,i*.87,-i*1.41,7,pine,false,true);
      species.add(full.species);
      expect(full.cards.some(p=>p.lift!>p.width*.1)).toBe(true);
      expect(full.cards.some(p=>Math.hypot(p.x-i*.87,p.z+i*1.41)>.5)).toBe(true);
      expect(full.stems.length).toBeLessThanOrEqual(9);
      expect(old.stems).toHaveLength(2);
      expect(full.stems.every(p=>p.start>p.end && p.end>0)).toBe(true);
    }
  }
  expect(species.size).toBe(4);
});
test("understory reserves fern and litter slots instead of growing the grass buffer",()=>{
  const make=(tile:PlantTile):RankedPlant[]=>Array.from({length:1600},(_,i)=>({rank:i/1600,card:{
    x:i%32, y:.08, z:i/32, width:1, height:1, rotation:0,tilt:.2,tint:0x7d954c,tile
  }}));
  for(const low of [false,true]){
    const all=budgetGrass(make(plantTile.meadow),make(plantTile.grass),low,make(plantTile.fern));
    expect(all.length).toBe(low?plantBudget.grassCardsLow:plantBudget.grassCards);
    expect(all.filter(p=>p.tile===plantTile.fern)).toHaveLength(low?38:80);
  }
});
