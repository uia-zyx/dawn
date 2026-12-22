import {test,expect} from "vitest";
import {vehicleHullArt,staticVehicleArt,carArtVariant,survivingLamps,carNoseTail} from "../src/config/vehicleArt";
import {emptyPanels} from "../src/config/vehiclePhysics";
const intact={style:"sedan" as const,color:0x6d9285,hp:160,maxHp:160,wet:0,night:false,detailed:true};
test("class silhouettes are bounded and physically distinguishable",()=>{
 const cars=(["sedan","pickup","van"] as const).map(style=>vehicleHullArt({...intact,style}));
 const [sedan,pickup,van]=cars;
 expect(sedan.some(p=>p.tag==="trunk")).toBe(true);
 expect(pickup.some(p=>p.tag==="bedFloor")&&pickup.some(p=>p.tag==="bedRail")&&!pickup.some(p=>p.tag==="trunk")).toBe(true);
 expect(van.find(p=>p.tag==="roof")!.y).toBeGreaterThan(sedan.find(p=>p.tag==="roof")!.y+.4);
 expect(van.some(p=>p.tag==="rearDoorSplit")).toBe(true);
 for(const a of cars){expect(a.length).toBeLessThan(110);expect(a.every(p=>p.w>0&&p.h>0&&p.d>0&&Number.isFinite(p.x+p.y+p.z))).toBe(true);}
 const variants=new Set(Array.from({length:64},(_,i)=>carArtVariant("sedan",i*7919)));
 expect(variants.size).toBe(2);
});
test("physical damage changes shape and glazing, not merely paint color",()=>{
 const damage={front:.86,rear:.58,left:.70,right:.11};
 const car={...intact,hp:45,panels:damage,mudCoat:.71,night:true};
 const before=vehicleHullArt(intact),after=vehicleHullArt(car);
 expect(after.some(p=>p.tag==="engineBay")&&!after.some(p=>p.tag==="hood")).toBe(true);
 expect(after.some(p=>p.tag==="foldedHood")).toBe(true);
 expect(after.some(p=>p.tag==="brokenGlassShard")&&!after.some(p=>p.tag==="windshield")).toBe(true);
 expect(after.some(p=>p.tag==="rustChip")&&after.some(p=>p.tag==="mudStreak")).toBe(true);
 expect(carNoseTail(damage).nose).toBeLessThan(carNoseTail(emptyPanels()).nose-.4);
 expect(after.find(p=>p.tag==="frontBumper")!.z).toBeLessThan(before.find(p=>p.tag==="frontBumper")!.z);
 expect(survivingLamps(car).front).toEqual([false,false]);
 expect(survivingLamps({...intact,panels:{...emptyPanels(),front:.45}}).front).toEqual([false,true]);
});
test("a burned car loses glazing, flooding dims rather than removes intact cabin",()=>{
 const burned=vehicleHullArt({...intact,hp:0,wreckKind:"burned"});
 const flooded=vehicleHullArt({...intact,hp:0,wreckKind:"flooded",wet:1});
 expect(!burned.some(p=>p.tag==="windshield"||p.tag==="roof")).toBe(true);
 expect(burned.some(p=>p.tag==="burnedRoofRail")).toBe(true);
 expect(flooded.some(p=>p.tag==="roof"||p.tag==="windshield")).toBe(true);
 expect(survivingLamps({...intact,waterlog:.97}).front).toEqual([false,false]);
});
test("voxel shells use hard-edged cuboids, contiguous beltlines and stepped roof slabs",()=>{
 for(const style of ["sedan","pickup","van"] as const){
   const art=vehicleHullArt({...intact,style});
   expect(art.every(p=>!p.round)).toBe(true);
   expect(art.some(p=>p.tag==="roofCrown")).toBe(true);
   expect(art.some(p=>p.tag==="cabinBase")&&art.some(p=>p.tag==="frontValance")).toBe(true);
   const roof=art.find(p=>p.tag==="roof")!,crown=art.find(p=>p.tag==="roofCrown")!;
   expect(roof.w).toBeGreaterThan(crown.w);expect(roof.d).toBeGreaterThan(crown.d);
   expect(crown.y).toBeGreaterThan(roof.y);
   expect(art.filter(p=>p.tag==="windshield").length).toBe(1);
 }
});
test("parked scenery and roadside wreck share angular road car shell and retain wheel state",()=>{
 const parked=staticVehicleArt(0x986c4c,false,true),wreck=staticVehicleArt(0x986c4c,true,true);
 expect(parked.some(p=>p.tag==="roofCrown")&&parked.some(p=>p.tag==="headlightLens")).toBe(true);
 expect(wreck.some(p=>p.tag==="burnedRoofRail")&&!wreck.some(p=>p.tag==="windshield")).toBe(true);
 expect(parked.filter(p=>p.tag==="tire").length).toBeGreaterThan(wreck.filter(p=>p.tag==="tire").length);
 expect([...parked,...wreck].every(p=>!p.round)).toBe(true);
});
