import { expect,test } from "vitest";
import { airborneLeaf, groundLeaves, leafBudget, leafSeason, leafSource, leafWind } from "../src/engine/leafDesign";
import { crownDesign,crownSize,plantTile } from "../src/engine/plantDesign";

test("deciduous seasonal contrast is seeded and ground litter has a tight per-tree footprint",()=>{
  const seasons=new Set<string>();
  for(let i=0;i<48;i++){
    const source=leafSource(44,i*9.3,-i*7.1,1,6.1,2.1,false);
    seasons.add(source.season);
    expect(source.season).toBe(leafSeason(44,source.x,source.z,false));
    expect(groundLeaves(source,false)).toEqual(groundLeaves(source,false));
    for(const low of [false,true]){
      const litter=groundLeaves(source,low);
      expect(litter.length).toBeLessThanOrEqual(low?8:15);
      expect(litter.some(p=>p.tile===plantTile.litter)).toBe(true);
      expect(litter.some(p=>p.tile===plantTile.looseLeaf)).toBe(true);
      expect(litter.every(p=>Math.hypot(p.x-source.x,p.z-source.z)<5)).toBe(true);
    }
  }
  expect(seasons.size).toBe(3);
  expect(leafBudget.airborneLow).toBeLessThan(leafBudget.airborne);
  expect(leafBudget.groundLow).toBeLessThan(leafBudget.ground);
});
test("leaf flight descends from crowns to ground, rotates and drifts harder in storm",()=>{
  const source=leafSource(44,-72,37,5,6.5,2,false);
  const calm=leafWind(5,0,0),wind=leafWind(5,.9,1);
  expect(Math.hypot(wind.x,wind.z)).toBeGreaterThan(Math.hypot(calm.x,calm.z)*2);
  const trajectory=Array.from({length:720},(_,i)=>airborneLeaf(source,0,i/60,calm));
  let run=0,chosen=0;
  for(let i=0;i<trajectory.length;i++){
    if(trajectory[i]&&trajectory[i-1]&&trajectory[i]!.life>trajectory[i-1]!.life){
      run++;
      if(run>55){chosen=i;break;}
    } else run=0;
  }
  const first=trajectory[chosen-36]!,later=trajectory[chosen]!;
  expect(first).toBeDefined();
  expect(later.y).toBeLessThan(first.y);
  expect(later.rotation).not.toBe(first.rotation);
  expect(later.x).not.toBe(first.x);
  expect(later.y).toBeGreaterThan(source.y);
  expect(later.width).toBeLessThan(.50);
});
test("flight source dimensions match crown appearance on all tree settings",()=>{
  for(const wet of [false,true])for(const pine of [false,true]){
    const size=crownSize(64,5,16,pine,wet),art=crownDesign(64,5,16,12,pine,wet,true);
    expect(size.height).toBe(art.height);
    expect(size.radius).toBe(art.radius);
  }
});
