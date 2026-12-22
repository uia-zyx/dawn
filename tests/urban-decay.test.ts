import {expect,test} from "vitest";
import {cityIdentity,reclaimCity,buildingDecay} from "../src/engine/urbanDecay";
import {drawUrbanRoof,drawUrbanStorey,urbanSkin,type BuildingFace} from "../src/engine/urbanArchitecture";
import {expandAround,generate,pruneRegion,terrain,urbanDistricts,shore} from "../src/engine/region";
import {seedKey} from "../src/engine/scenery";
import {route} from "../src/config/route";

test("capital districts and other towns have persistent, distinct architecture identities",()=>{
  generate("dawn");
  const story=route.map(p=>[p.x,p.z]);
  const metro=[...urbanDistricts.values()].filter(p=>p.kind==="metro");
  expect(metro).toHaveLength(5);
  expect(new Set(metro.map(p=>p.identity.id)).size).toBe(5);
  expect(new Set(metro.map(p=>p.identity.tint)).size).toBe(5);
  expect(metro.filter(p=>p.signature).length).toBeGreaterThanOrEqual(3);
  for(const p of metro){
    for(const lot of p.lots){
      expect(lot.access[0]).toEqual({x:lot.x,z:lot.z+lot.radius+1});
    }
    if(p.signature)expect(shore(p.signature.x,p.signature.z)).toBeGreaterThan(4);
  }
  expandAround({x:10400,z:12000});
  const far=[...urbanDistricts.values()].filter(p=>p.kind==="town");
  expect(new Set(far.map(p=>p.identity.salt)).size).toBe(far.length);
  const old=JSON.stringify(metro.map(d=>[d.identity,d.signature,d.lots.map(s=>[s.x,s.z])]));
  pruneRegion({x:10400,z:12000});
  expandAround({x:0,z:0});
  expect(JSON.stringify([...urbanDistricts.values()].filter(d=>d.kind==="metro")
    .map(d=>[d.identity,d.signature,d.lots.map(s=>[s.x,s.z])]))).toBe(old);
  expect(route.map(p=>[p.x,p.z])).toEqual(story);
},12000);

test("reclaimed plants keep river, bridge, zebra and the main lane clear",()=>{
  for(const key of [0,1,2,3,4]){
    const id=cityIdentity(234,key,1);
    expect(reclaimCity(123,id,{edge:-1,street:4,road:4,surface:"sidewalk"},12,15)).toBe(0);
    expect(reclaimCity(123,id,{edge:4,street:2,road:2,surface:"asphalt"},12,15)).toBe(0);
    expect(reclaimCity(123,id,{edge:4,street:4,road:4,surface:"crossing"},12,15)).toBe(0);
  }
  generate("dawn");
  const city=urbanDistricts.get("0,0")!;
  let edge=0,loads=0;
  for(let x=-245;x<=20;x+=2)for(let z=-150;z<-35;z+=2){
    const t=terrain(x,z),g=reclaimCity(seedKey("dawn"),city.identity,t,x,z);
    if(t.street<2.8)expect(g).toBe(0);
    if(g>.18){
      if(t.street>=2.8&&t.street<6.45)edge++;
      else loads++;
    }
  }
  expect(edge).toBeGreaterThan(50);
  expect(loads).toBeGreaterThan(100);
});

test("dressing broken upper floors and roof changes silhouette without changing their floor datum",()=>{
  const seed=89122,id=cityIdentity(seed,0,0),skin=urbanSkin(seed,44,86,14,false,id);
  const fresh:number[][]=[],ruin:number[][]=[];
  const sink=(a:number[][]):BuildingFace=>(...args)=>{a.push(args);};
  drawUrbanStorey(sink(fresh),seed,44,86,8,4,skin,1,true,true,true,true);
  drawUrbanRoof(sink(fresh),seed,44,86,8,14,skin,true);
  drawUrbanStorey(sink(ruin),seed,44,86,8,4,skin,1,true,true,true,false,.92,true);
  drawUrbanRoof(sink(ruin),seed,44,86,8,14,skin,true,.92,true,1);
  expect(fresh).not.toEqual(ruin);
  expect(ruin.some(o=>o[1]===14)).toBe(true);
  expect(ruin.some(o=>o[1]<14&&o[0]>2)).toBe(true);
  expect(ruin.length).toBeLessThan(fresh.length);
  expect(buildingDecay(seed,44,86,id)).toBe(buildingDecay(seed,44,86,id));
});
