import { expect,test } from "vitest";
import { crush,emptyPanels,impactPanel,repairPanels,rutGain,waterPhysics } from "../src/config/vehiclePhysics";
import { pressRut,rutAt,ruts } from "../src/engine/ruts";
import { generate, terrain, shore, sites, roads } from "../src/engine/region";
import { route } from "../src/config/route";
import { waterDepth } from "../src/engine/river";
import { mudDepth } from "../src/config/offroad";

test("shallow water reduces traction; following the lake inward floods the engine",()=>{
  expect(waterPhysics(.22,.24,0,.03,"sedan").power).toBeGreaterThan(.5);
  expect(waterPhysics(.5,.8,0,.03,"pickup").power).toBeGreaterThan(waterPhysics(.5,.8,0,.03,"sedan").power);
  let fill=0;
  let step=waterPhysics(1.48,1.52,fill,.035,"sedan");
  for(let n=0;n<100;n++){step=waterPhysics(1.48,1.52,fill,.035,"sedan"); fill=step.waterlog;}
  expect(step.stalled).toBe(true);
  expect(step.power).toBe(0);
  expect(step.traction).toBeLessThan(.4);
  expect(waterPhysics(.05,.08,fill,3,"sedan").stalled).toBe(false);
});
test("impact direction crushes only the struck panels and repair reverses deformation",()=>{
  const front=impactPanel(Math.PI/2,1.1,.04);
  const right=impactPanel(Math.PI/2,0,-1.2);
  expect([front,right]).toEqual(["front","right"]);
  const dent=crush(emptyPanels(),front,15);
  expect(dent.front).toBeGreaterThan(.4);
  expect(dent.right).toBe(0);
  expect(crush(dent,right,12).right).toBeGreaterThan(.24);
  expect(repairPanels(dent,1)).toEqual(emptyPanels());
});
test("tires change terrain continuously, more under wheel slip, with bounded height",()=>{
  ruts.clear();
  expect(rutGain(.13,1,7,.2,.08)).toBe(0);
  expect(rutGain(.85,1.18,1,.95,.08)).toBeGreaterThan(rutGain(.85,1,1,0,.08));
  for(let i=0;i<80;i++)pressRut(2,1,.036);
  expect(rutAt(2,1)).toBeGreaterThan(.39);
  expect(rutAt(2.5,1)).toBeCloseTo(rutAt(2,1)/2);
  expect(rutAt(4,4)).toBe(0);
  ruts.clear();
});
test("prove lake shallows and recognizable mud locations in the default seed",()=>{
  generate("dawn");
  const lakePaths=[];
  for(let z=-1025;z<-915;z++){
    const coast=Array.from({length:75},(_,i)=>[-873-i,z,shore(-873-i,z),waterDepth({x:-873-i,z})]);
    if(coast.some(p=>p[3]>.16&&p[3]<.65)&&coast.some(p=>p[3]>1.2))lakePaths.push(coast);
  }
  expect(lakePaths.length).toBeGreaterThan(0);
  const crossing=roads.find(p=>shore(p.x,p.z)<-1);
  expect(crossing).toBeDefined();
  expect(waterDepth(crossing!)).toBe(0);
  const swamp=[];
  for(let z=-1075;z<-965;z++)for(let x=-935;x<-810;x++){
    const t=terrain(x,z),d=mudDepth(t,0);
    if(d>.64 && t.edge>1 && t.road>8 && !sites.some(s=>Math.hypot(s.x-x,s.z-z)<s.radius+7))
      swamp.push({x,z,d,along:mudDepth(terrain(x,z+3),0)});
  }
  expect(swamp.length).toBeGreaterThan(0);
  expect(route[1].title).toBe("Дом у старой дороги");
});
