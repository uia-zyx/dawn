import {expect,test} from "vitest";
import {vehicleHullArt,staticVehicleArt} from "../src/config/vehicleArt";
import {vehicleSurface,materialResponse,surfaceSpecs,type SurfaceFamily} from "../src/config/pbrSurfaces";
import {emptyPanels} from "../src/config/vehiclePhysics";
import {createHash} from "node:crypto";
import {writeFileSync} from "node:fs";
// Exact previous material classifier for before/after comparison.
function legacy(tag:string):SurfaceFamily{
 const k=tag.toLowerCase();
 if(/glass|windshield|mirror|lens/.test(k))return "glass";
 if(/seat|dashboard/.test(k))return "fabric";
 if(/tire|rubber|sill|seal/.test(k))return "rubber";
 if(/engine|member|handle|rim|hub|rib|metal|rail|bumper|exhaust|grille|guard/.test(k))return "metal";
 if(/mud|dirt|rust|ash|soot/.test(k))return "soil";
 return "paintedMetal";
}
test('real vehicle art retains geometry and paint while fixing only non-glass trim',()=>{
 const stats:Record<string,{count:number;materials:string[];colors:number[]}>= {};
 let models=0,changed=0,total=0,trueMirrors=0;const digest=createHash("sha256");
 const check=(art:ReturnType<typeof vehicleHullArt>)=>{
  const before=JSON.stringify(art);digest.update(before);
  for(const p of art){total++;const old=legacy(p.tag),now=vehicleSurface(p.tag);
   const target=/^(sideGlassSeal|windshieldSeal|rearGlassSeal)$/.test(p.tag)?"rubber":/^(mirror|mirrorArm)$/.test(p.tag)?"plastic":old;
   expect(now).toBe(target);
   if(p.tag==="mirrorGlass"){expect(now).toBe("glass");trueMirrors++;}
   if(now!==old){
    expect(old).toBe("glass");changed++;
    for(const wet of [0,1])expect(materialResponse(surfaceSpecs[now],wet,0,.03).roughness).toBeGreaterThan(materialResponse(surfaceSpecs[old],wet,0,.03).roughness);
   }
   if(!/seal|mirror/i.test(p.tag))continue;
   const s=stats[p.tag]??={count:0,materials:[],colors:[]};s.count++;if(!s.materials.includes(now))s.materials.push(now);if(!s.colors.includes(p.color))s.colors.push(p.color);
  }
  expect(JSON.stringify(art)).toBe(before);
 };
 for(const style of ["sedan","pickup","van"] as const)for(const color of [0x6da293,0xbc6c3e,0xd3c5a5,0x346d80])for(const detailed of [false,true])for(const wet of [0,1])for(const damage of [false,true]){
  const art=vehicleHullArt({style,color,hp:damage?60:160,maxHp:160,wet,night:false,detailed,panels:damage?{front:.4,rear:.2,left:.1,right:.5}:emptyPanels()});models++;
  check(art);
 }
 for(const detailed of [false,true])check(staticVehicleArt(0x346d80,false,detailed));
 expect({models,changed,trueMirrors}).toEqual({models:96,changed:796,trueMirrors:196});
 expect(stats.sideGlassSeal.materials).toEqual(["rubber"]);expect(stats.windshieldSeal.materials).toEqual(["rubber"]);expect(stats.rearGlassSeal.materials).toEqual(["rubber"]);expect(stats.mirror.materials).toEqual(["plastic"]);expect(stats.mirrorArm.materials).toEqual(["plastic"]);expect(stats.mirrorGlass.materials).toEqual(["glass"]);
 const geometry=digest.digest("hex");
 if(process.env.DAWN_TRIM_OUTPUT)writeFileSync(process.env.DAWN_TRIM_OUTPUT,JSON.stringify({models,changed,total,trueMirrors,geometry,stats},null,2));
});
