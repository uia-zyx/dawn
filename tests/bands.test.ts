import {expect,test} from "vitest";
import {bandPatrol,bandProfile,bandStance,combatKey,permissionKey,warningKey} from "../src/config/bands";
test("old passage flags and warnings migrate without a save version bump",()=>{
  const id="trail-camp:2:-1:0";
  const flags=new Set<string>();
  expect(bandStance(flags,id)).toBe("neutral");
  flags.add(warningKey(id));
  expect(bandStance(flags,id)).toBe("warned");
  flags.add(permissionKey(id));
  expect(bandStance(flags,id)).toBe("agreed");
  flags.add(combatKey(id));
  expect(bandStance(flags,id)).toBe("hostile");
  expect(bandStance(new Set(),id,true)).toBe("hostile");
  expect(bandStance(flags,"trail-camp:2:-1:1")).toBe("neutral");
});
test("encounters contain both standing sentries and local roaming patrols",()=>{
  const profiles=new Set<string>();
  for(let i=1;i<30;i++)profiles.add(bandProfile("trail-camp:2:"+i+":1").deal);
  expect(profiles).toEqual(new Set(["water","food"]));
  const p={x:390,z:956}, id=6400000081;
  const route=Array.from({length:4},(_,i)=>bandPatrol(p,id,i*8));
  expect(new Set(route.map(r=>JSON.stringify(r))).size).toBe(4);
  expect(route.every(r=>Math.hypot(p.x-r.x,p.z-r.z)<3.9)).toBe(true);
  expect(bandPatrol(p,id,24)).toEqual(route[3]);
});
