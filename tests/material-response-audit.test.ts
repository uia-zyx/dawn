import {expect,test} from "vitest";
import {writeFileSync} from "node:fs";
import {materialResponse,surfaceSpecs} from "../src/config/pbrSurfaces";
import {materialHeight,materialNormalLayers,buildMaterialNormalAtlas,normalMapSize} from "../src/config/materialNormals";

test("deterministic material response sweep and actual normal atlas audit",()=>{
 const counts={brdf:0,textureTexels:0,tileSamples:0};
 let violations=0,maxNormalLengthError=0,maxTileDifference=0;
 let oldGlossBelowFloor=0,newGlossBelowFloor=0,fullyUnresolvedNormals=0;
 const families:Record<string,{cases:number;roughMin:number;roughMax:number;absorptionMin:number;roofWet:number;undersideWet:number;roofWetRoughness:number;previousRoofWetRoughness:number;}>={};
 // Each point is a distinct family, film moisture, signed normal and
 // projected texture footprint; a full deterministic Cartesian sweep.
 for(const [name,spec] of Object.entries(surfaceSpecs)){
   const top=materialResponse(spec,1,1,0),bottom=materialResponse(spec,1,-1,0);
   const r=families[name]={cases:0,roughMin:1,roughMax:0,absorptionMin:1,roofWet:top.wet,
     undersideWet:bottom.wet,roofWetRoughness:top.roughness,previousRoofWetRoughness:Math.max(.085,spec[0]-spec[3]*.72)};
   for(let wi=0;wi<32;wi++)for(let ni=0;ni<32;ni++)for(let fi=0;fi<24;fi++){
     const wet=wi/31,ny=-1+2*ni/31,footprint=.24*fi/23;
     const m=materialResponse(spec,wet,ny,footprint);
     const dry=materialResponse(spec,0,ny,footprint);
     const near=materialResponse(spec,wet,ny,0);
     counts.brdf++;r.cases++;
     r.roughMin=Math.min(r.roughMin,m.roughness);r.roughMax=Math.max(r.roughMax,m.roughness);
     r.absorptionMin=Math.min(r.absorptionMin,m.absorption);
     const oldR=Math.max(.085,Math.min(.99,spec[0]-spec[3]*wet*.72));
     if(oldR<.12)oldGlossBelowFloor++;
     if(m.roughness<.12-1e-8)newGlossBelowFloor++;
     if(footprint>=.11&&m.normalStrength===0)fullyUnresolvedNormals++;
     if(!Object.values(m).every(Number.isFinite)||m.roughness<.12-1e-8||m.roughness>.99||
       m.metallic!==spec[1]||m.absorption<.77||m.absorption>1||
       m.normalStrength<0||m.normalStrength>1||m.wet<0||m.wet>1||
       m.roughness>dry.roughness+1e-8||m.roughness<near.roughness-1e-8||
       m.absorption>dry.absorption+1e-8||(footprint>=.11&&m.normalStrength!==0))violations++;
   }
 }
 // The actual atlas consumed by the GPU, not an illustrative substitute:
 // decode each of the 9*128*128 quantized texels and check unit outward normal.
 const atlas=buildMaterialNormalAtlas();
 for(let i=0;i<atlas.length;i+=4){
   const x=atlas[i]*2/255-1,y=atlas[i+1]*2/255-1,z=atlas[i+2]*2/255-1;
   const error=Math.abs(Math.hypot(x,y,z)-1);
   counts.textureTexels++;maxNormalLengthError=Math.max(error,maxNormalLengthError);
   if(!Number.isFinite(error)||error>.007||z<.4)violations++;
 }
 // Vary both axes, including negative and translated UV coordinates.
 for(const layer of materialNormalLayers)for(let i=0;i<2048;i++){
   const u=(i*0.618033988749895)%1-1,v=(i*0.414213562373095)%1-.5;
   const a=materialHeight(layer,u,v),b=materialHeight(layer,u+2,v-3);
   const diff=Math.abs(a-b);counts.tileSamples++;maxTileDifference=Math.max(maxTileDifference,diff);
   if(!Number.isFinite(a)||a<0||a>1||diff>1e-8)violations++;
 }
 const report={method:"deterministic CPU material response/texture audit; no FPS measurement or full gameplay runs",
  counts:{...counts,total:Object.values(counts).reduce((a,b)=>a+b,0)},atlas:{size:normalMapSize,layers:materialNormalLayers.length,maxNormalLengthError,maxTileDifference},
  oldGlossBelowFloor,newGlossBelowFloor,fullyUnresolvedNormals,violations,families};
 if(process.env.DAWN_MATERIAL_AUDIT)writeFileSync(process.env.DAWN_MATERIAL_AUDIT,JSON.stringify(report,null,2)+"\n");
 expect(counts.brdf).toBe(11*32*32*24);
 expect(violations).toBe(0);
 expect(oldGlossBelowFloor).toBeGreaterThan(0);
 expect(newGlossBelowFloor).toBe(0);
 expect(fullyUnresolvedNormals).toBeGreaterThan(100000);
 expect(families.concrete.roofWet).toBeGreaterThan(families.concrete.undersideWet*5);
 expect(families.concrete.absorptionMin).toBeLessThan(families.glass.absorptionMin);
 expect(families.glass.roofWetRoughness).toBeLessThan(families.concrete.roofWetRoughness);
},20000);
