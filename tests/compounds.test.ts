import {expect,test} from "vitest";
import {compoundDiscoveryKey,compoundEntry,compoundFixtures,placeCompound} from "../src/engine/compoundPlan";
import {expandAround,generate,pruneRegion,shore,sites} from "../src/engine/region";
import {route} from "../src/config/route";

test("rare compounds are deterministic and outside legacy building footprints",()=>{
  generate("dawn");
  const story=route.map(p=>[p.x,p.z]);
  const result=[];
  for(const x of [2100,-2100]){
    expandAround({x,z:1100});
    const s=sites.find(p=>p.compound===(x>0?"shelter":"factory")&&Math.sign(p.x)===Math.sign(x));
    expect(s).toBeDefined();
    if(!s?.compound)throw Error("missing complex");
    expect(s.radius).toBeGreaterThan(30);
    expect(compoundEntry({...s,compound:s.compound}).z).toBeGreaterThan(s.z+24);
    for(const dx of [-s.radius,0,s.radius])for(const dz of [-s.radius,0,s.radius])
      expect(shore(s.x+dx,s.z+dz)).toBeGreaterThanOrEqual(5);
    expect(sites.filter(p=>p!==s).every(p=>Math.max(Math.abs(p.x-s.x),Math.abs(p.z-s.z))>=p.radius+s.radius)).toBe(true);
    result.push(compoundDiscoveryKey(s));
  }
  expect(new Set(result).size).toBe(2);
  pruneRegion({x:12800,z:12000});
  expandAround({x:-2100,z:1100});
  expandAround({x:2100,z:1100});
  expect(result.every(k=>sites.some(p=>p.compound&&compoundDiscoveryKey(p)===k))).toBe(true);
  expect(route.map(p=>[p.x,p.z])).toEqual(story);
  expect(placeCompound(22,0,1,{x:0,z:0},()=>true)).toBeUndefined();
},15000);

test("each room, loading yard and both shelter exits are walkable around solid fixtures",()=>{
  for(const compound of ["shelter","factory"] as const){
    const c={x:0,z:0,radius:compound==="shelter"?34:48,compound};
    const parts:ReturnType<typeof compoundFixtures>[number][]=[];
    for(let i=-2;i<=1;i++)for(let j=-2;j<=1;j++)parts.push(...compoundFixtures(c,i,j));
    expect(parts.length).toBeGreaterThan(compound==="shelter"?110:170);
    const open=(x:number,z:number)=>!(parts.some(o=>Math.abs(x-o.x)<o.w/2+.5&&Math.abs(z-o.z)<o.d/2+.5));
    const at=(x:number,z:number)=>x+","+z;
    const visited=new Set<string>(),q:[[number,number]]=[[0,compoundEntry(c).z]];
    visited.add(at(...q[0]));
    for(let i=0;i<q.length;i++){
      const [x,z]=q[i];
      for(const [a,b] of [[x-1,z],[x+1,z],[x,z-1],[x,z+1]] as const){
        if(Math.max(Math.abs(a),Math.abs(b))>c.radius||visited.has(at(a,b))||!open(a,b))continue;
        q.push([a,b]);visited.add(at(a,b));
      }
    }
    const rooms=compound==="shelter"?[[-11,12],[11,12],[-11,-3],[11,-3],[-11,-18],[11,-18],[0,-30]]:
      [[-23,-11],[18,-8],[-27,24],[24,18],[26,33],[0,-35]];
    for(const [x,z] of rooms)expect(visited.has(at(x,z)),compound+" "+x+","+z).toBe(true);
  }
});
