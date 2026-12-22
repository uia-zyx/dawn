import {expect,test} from "vitest";
import {nodeId} from "../src/engine/cityRoutes";
import {settlementName} from "../src/engine/settlementNames";
import {expandAround,generate,pruneRegion,roadDistance,sites,shore,terrain,urbanDistricts,villages} from "../src/engine/region";
import {route} from "../src/config/route";

test("hybrid neighborhoods are connected, orthogonal doglegs, loops and cul-de-sacs keep dry walkable beds",()=>{
  const allCenters=new Set<string>();
  for(const seed of ["dawn","north","Аврора"]){
    generate(seed);
    expandAround({x:3072,z:3072});
    const roles=new Set<string>(), scales=new Set<number>(),centers=new Set<string>();
    for(const d of urbanDistricts.values()){
      if(d.authored){centers.add(d.authored.name);allCenters.add(d.authored.name);}
      const visits=new Set<string>(), neighbors=new Map<string,string[]>();
      for(const s of d.streets)for(const [a,b] of [[s.a,s.b],[s.b,s.a]]){
        const id=nodeId(a), row=neighbors.get(id);
        if(row)row.push(nodeId(b));else neighbors.set(id,[nodeId(b)]);
      }
      if(!neighbors.size)continue;
      const queue=[nodeId(d.hub)];visits.add(queue[0]);
      for(let i=0;i<queue.length;i++)for(const p of neighbors.get(queue[i])??[])
        if(!visits.has(p)){visits.add(p);queue.push(p);}
      expect(visits.size).toBe(neighbors.size);
      for(const lane of d.secondary??[]){
        roles.add(lane.role);
        if(lane.role==="spur")expect(neighbors.get(nodeId(lane.paths.at(-1)!))?.length).toBe(1);
        for(let i=1;i<lane.paths.length;i++){
          const a=lane.paths[i-1],b=lane.paths[i],vert=a.x===b.x;
          expect(vert||a.z===b.z).toBe(true);
          expect((neighbors.get(nodeId(a))??[]).includes(nodeId(b))).toBe(true);
          scales.add(Math.round(Math.hypot(b.x-a.x,b.z-a.z)));
          for(const t of [0,.17,.34,.50,.66,.83,1]){
            const p={x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t};
            expect(roadDistance(p.x,p.z)).toBeLessThan(.001);
            for(const side of [-5.2,0,5.2])expect(shore(p.x+(vert?side:0),p.z+(vert?0:side))).toBeGreaterThan(1.7);
            expect(sites.filter(s=>Math.max(Math.abs(s.x-p.x),Math.abs(s.z-p.z))<s.radius+5.7).map(s=>[s.name,s.x,s.z,s.radius,p.x,p.z,d.id])).toEqual([]);
          }
          const p={x:(a.x+b.x)*.5,z:(a.z+b.z)*.5};
          expect(terrain(p.x,p.z).surface).toBe("asphalt");
        }
      }
      for(const lot of d.lots)for(let i=2;i<lot.access.length;i++){
        const a=lot.access[i-1],b=lot.access[i];
        expect(roadDistance((a.x+b.x)*.5,(a.z+b.z)*.5)).toBeLessThan(.02);
      }
    }
    expect(roles).toEqual(new Set(["loop","dogleg","spur"]));
    expect(scales.size).toBeGreaterThan(8);
    expect(centers.size).toBeGreaterThanOrEqual(5);
  }
  expect(allCenters.size).toBeGreaterThanOrEqual(9);
},16000);

test("signed settlement addresses guarantee distinct full names across generations; coordinates remain stable",()=>{
  const names=new Set<string>();
  for(let i=0;i<160;i++){
    const a=11+i*17,b=(i%2===0?1:-1)*Math.floor(i*.81);
    names.add(settlementName(61429,a,b,"town"));
    names.add(settlementName(61429,-a,b,"village"));
  }
  expect(names.size).toBe(320);
  expect(settlementName(61429,81,-212,"town")).toBe(settlementName(61429,81,-212,"town"));
  generate("dawn");
  const story=route.map(p=>[p.x,p.z]);
  const d=urbanDistricts.get("0,0")!;
  const prior=JSON.stringify([d.name,d.secondary,d.authored,d.lots]);
  const villageNames=[...villages.values()].map(v=>v.name);
  expect(new Set(villageNames).size).toBe(villageNames.length);
  expandAround({x:-3072,z:3072});pruneRegion({x:-3072,z:3072});
  expandAround({x:0,z:0});
  const regroup=urbanDistricts.get("0,0")!;
  expect(prior).toBe(JSON.stringify([regroup.name,regroup.secondary,regroup.authored,regroup.lots]));
  expect(story).toEqual(route.map(p=>[p.x,p.z]));
});
