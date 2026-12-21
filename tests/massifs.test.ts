import { expect,test } from "vitest";
import { habitat } from "../src/engine/biomes";
import { massifTile,massifsForSeed,withinMassif } from "../src/engine/massifs";
import { expedition,expandAround,generate,mountainAt,pruneRegion,terrain } from "../src/engine/region";
import { route } from "../src/config/route";

test("huge natural ranges are rare, spatially coherent, seeded and stable across cache eviction",()=>{
  for(const seed of ["dawn","north","Аврора"]){
    const lookup=massifsForSeed(seed);
    let lands=0, alpine=0;
    for(let i=-6;i<=6;i++)for(let j=-6;j<=6;j++){
      const r=lookup((i+.5)*massifTile,(j+.5)*massifTile);
      if(!r)continue;
      lands++;
      expect(r.major*2).toBeGreaterThanOrEqual(5600);
      expect(r.minor*2).toBeGreaterThanOrEqual(2700);
      expect(withinMassif(r,r.x,r.z)).toBe(true);
      expect(withinMassif(r,r.x+r.major*r.cos*.8,r.z+r.major*r.sin*.8)).toBe(true);
      expect(withinMassif(r,r.x+r.major*1.1,r.z)).toBe(false);
      alpine+=Math.PI*r.major*r.minor;
    }
    expect(lands).toBeGreaterThan(30);
    expect(alpine/(169*massifTile**2)).toBeLessThan(.009);
    expect(alpine/(169*massifTile**2)).toBeGreaterThan(.002);
    const reference=lookup(7*massifTile,12*massifTile);
    for(let k=0;k<200;k++)lookup(k*massifTile,10*massifTile);
    expect(lookup(7*massifTile,12*massifTile)).toEqual(reference);
  }
});

test("distant North expedition passes through one named range with rocky relief, snow caps and clear road valleys",()=>{
  generate("dawn");
  const original=route.map(p=>[p.x,p.z]);
  for(let x=-5200;x<=5200;x+=130)for(let z=-5200;z<=5200;z+=130){
    const t=terrain(x,z);
    expect(t.massif).toBeUndefined();
    expect(t.h).toBeLessThan(5.1);
    expect(habitat(t)).not.toBe("snow");
  }
  const north=expedition.filter(row=>row.chapter===1);
  const trail=north[Math.floor(north.length/2)].trail;
  const mid=trail[Math.floor(trail.length*.53)];
  const range=mountainAt(mid.x,mid.z)!;
  expect(range.name).toBe("Северный перевал");
  expect(range.major*2).toBe(8900);
  expandAround(mid);
  for(const p of trail.slice(Math.floor(trail.length*.53)-6,Math.floor(trail.length*.53)+7)){
    const ground=terrain(p.x,p.z);
    expect(ground.h).toBeLessThan(.5);
    expect(habitat(ground)).not.toBe("snow");
  }
  // Same streamed destination tested by the production-browser world tour.
  const summit={x:368184.5,z:-42153.5};
  expandAround(summit);
  expect(habitat(terrain(summit.x,summit.z))).toBe("snow");
  expect(terrain(summit.x,summit.z).h).toBeGreaterThan(110);
  let max=0,counts={snow:0,rock:0,green:0};
  for(let u=-3400;u<=3400;u+=97)for(let v=-1550;v<=1550;v+=85){
    const x=range.x+u*range.cos-v*range.sin,z=range.z+u*range.sin+v*range.cos;
    const t=terrain(x,z);
    if(t.massif!==range.name)continue;
    max=Math.max(max,t.h);
    const kind=habitat(t);
    if(kind==="snow"||kind==="rock")counts[kind]++;
    else if(kind==="forest"||kind==="open")counts.green++;
  }
  expect(max).toBeGreaterThan(95);
  expect(counts.snow).toBeGreaterThan(150);
  expect(counts.rock).toBeGreaterThan(200);
  expect(counts.green).toBeGreaterThan(200);
  pruneRegion(mid);
  expect(mountainAt(mid.x,mid.z)).toEqual(range);
  expect(route.map(p=>[p.x,p.z])).toEqual(original);
},15_000);
