import {expect,test,vi} from "vitest";
const quality=vi.hoisted(()=>({low:false}));
vi.mock("../src/engine/render",()=>({camera:{orthoRight:12,orthoTop:10},scene:{},get lowPower(){return quality.low;},VoxelBatch:class{constructor(){throw Error("unexpected voxel rebuild");}}}));
vi.mock("../src/engine/environmentSurface",()=>({EnvironmentSurface:class{}}));
vi.mock("../src/engine/wetTerrain",()=>({WetTerrain:class{}}));
vi.mock("@babylonjs/core/Materials/PBR/pbrMaterial",()=>({PBRMaterial:class{}}));
vi.mock("@babylonjs/core/Meshes/mesh",()=>({Mesh:class{attributes:Record<string,number[]>={};setVerticesData(k:string,v:number[]){this.attributes[k]=v;} dispose(){}}}));
vi.mock("@babylonjs/core/Meshes/mesh.vertexData",()=>({VertexData:class{static ComputeNormals(p:number[],_i:number[],n:number[]){for(let i=0;i<p.length;i+=3)n.push(0,1,0);}positions:number[]=[];indices:number[]=[];colors:number[]=[];applyToMesh(mesh:any){mesh.geometry={positions:this.positions,indices:this.indices,colors:this.colors};}}}));
vi.mock("../src/engine/water",()=>({surface:()=>{throw Error("unexpected water rebuild");}}));
vi.mock("../src/engine/plantLayer",()=>({disposePlants:()=>{},plantVisibility:()=>{},rebuildPlants:()=>{},refreshGrass:()=>{},supplyGrass:()=>{}}));
vi.mock("../src/engine/doorView",()=>({drawDoorFrame:()=>{}}));
vi.mock("../src/systems/vehicles",()=>({createCar:()=>({})}));
vi.mock("../src/systems/cityLife",()=>({cityDrivers:[]}));
vi.mock("../src/systems/search",()=>({collect:()=>{}}));
vi.mock("../src/systems/hud",()=>({notify:()=>{}}));
vi.mock("../src/systems/particles",()=>({burst:()=>{}}));
vi.mock("../src/systems/audio",()=>({sound:()=>{}}));
import {chunks,createChunk,resetWorldChunks,generatedCars,damage,destroyed,collected} from "../src/engine/world";
import {world} from "../src/engine/state";
import {generate,elevation,urbanDistricts,terrain,sites,excavated} from "../src/engine/region";
import {landscape} from "../src/engine/landscape";
import {citySurface} from "../src/engine/urbanMaterials";
import {writeFileSync} from "node:fs";
import {publicLotNeedsDrape,authoredGroundHeight,infillFoundationPlots} from "../src/engine/groundSurface";
import {presentInfill} from "../src/engine/world";
test('actual peripheral service paving uses exact terrain triangles and shared seam, not hidden level boxes',()=>{
 const modes=[];
 for(const low of [false,true]){
  world.seed="dawn";world.cars=[];world.drops=[];world.episode={step:1};world.floor=1;world.elapsed=9;
  quality.low=low;resetWorldChunks();generatedCars.clear();damage.clear();destroyed.clear();collected.clear();excavated.clear();generate("dawn");
  const x=-992.5,z=-1166.5,cx=Math.floor(x/32),cz=Math.floor(z/32);
  // Reverse owner generation order between quality presets.
  for(const i of low?[cx+1,cx,cx-1]:[cx-1,cx,cx+1])for(let j=cz-1;j<=cz+1;j++)createChunk(i,j,true);
  const target=[...urbanDistricts.values()].flatMap(d=>d.infill??[]).find(q=>q.x===x&&q.z===z)!;expect(target.kind).toBe("service");expect(publicLotNeedsDrape(target)).toBe(true);
  const props=[],meshPoints=[],seam=new Map<number,number[]>();let triangles=0,area=0,oldHidden=0,pads=0;
  for(const c of chunks.values()){
   const rects=c.cityPaving?.filter(p=>p.color===0x818076&&Math.abs(p.x-x)<3&&Math.abs(p.z-z)<3)??[];
   for(const o of c.objects)if(Math.abs(o.x-x)<3&&Math.abs(o.z-z)<3)props.push({x:o.x,z:o.z,type:o.type,w:o.w,d:o.d});
   if(!rects.length)continue;
   expect(c.ground.some(g=>g[4]===.017&&g[6]===0x818076&&Math.abs(g[0]-x)<3&&Math.abs(g[2]-z)<3)).toBe(false);
   landscape(c);const mesh=c.land as unknown as {geometry:{positions:number[];indices:number[];colors:number[]},attributes:Record<string,number[]>};
   const {positions:p,indices:idx,colors}=mesh.geometry,m=mesh.attributes.dawnSurface;
   for(const pad of rects){
    pads++;const found=new Set<number>();
    for(let i=0;i<p.length/3;i++){
     if(m[i*4+1]!==citySurface.slab||m[i*4+2]!==1||Math.abs(colors[i*4]-0x81/255)>1e-8||Math.abs(colors[i*4+1]-0x80/255)>1e-8||Math.abs(colors[i*4+2]-0x76/255)>1e-8)continue;
     const vx=p[i*3],vy=p[i*3+1],vz=p[i*3+2];
     if(Math.abs(vx-pad.x)>pad.w*.5+1e-8||Math.abs(vz-pad.z)>pad.d*.5+1e-8)continue;
     expect(Math.abs(vy-elevation(vx,vz)-pad.height)).toBeLessThan(1e-8);found.add(i);
     if(elevation(vx,vz)-.025>.0395)oldHidden++;
     if(Math.abs(vx+992)<1e-8){const key=Math.round(vz*1e8)/1e8;const list=seam.get(key)??[];list.push(vy);seam.set(key,list);}
     meshPoints.push([vx,vy,vz]);
    }
    for(let i=0;i<idx.length;i+=3)if(found.has(idx[i])&&found.has(idx[i+1])&&found.has(idx[i+2])){
     const a=idx[i]*3,b=idx[i+1]*3,d=idx[i+2]*3,px=(p[a]+p[b]+p[d])/3,py=(p[a+1]+p[b+1]+p[d+1])/3,pz=(p[a+2]+p[b+2]+p[d+2])/3;
     expect(Math.abs(py-elevation(px,pz)-pad.height)).toBeLessThan(1e-8);
     area+=Math.abs((p[b]-p[a])*(p[d+2]-p[a+2])-(p[d]-p[a])*(p[b+2]-p[a+2]))*.5;triangles++;
    }
   }
  }
  expect(pads).toBe(2);expect(area).toBeCloseTo(target.w*target.d,8);expect(oldHidden).toBeGreaterThan(30);expect(triangles).toBeLessThan(100);
  expect([...seam.values()].filter(v=>v.length>1).length).toBeGreaterThan(2);for(const v of seam.values())expect(Math.max(...v)-Math.min(...v)).toBeLessThan(1e-8);
  props.sort((a,b)=>a.x-b.x);expect(props).toEqual([{x:-993.722,z:-1165.93,type:"urbanBin",w:.54,d:.5},{x:-991.654,z:-1167.15,type:"urbanPlanter",w:1.62,d:1.03}]);
  meshPoints.sort((a,b)=>a[0]-b[0]||a[2]-b[2]||a[1]-b[1]);modes.push({pads,area:Math.round(area*1e8)/1e8,triangles,oldHidden,points:meshPoints,props});
 }
 expect(modes[0]).toEqual(modes[1]);
 if(process.env.DAWN_CITY_PAVING_PROOF)writeFileSync(process.env.DAWN_CITY_PAVING_PROOF,JSON.stringify(modes.map(({points,...r})=>({...r,vertices:points.length})),null,2));resetWorldChunks();
},180000);
test('most actual public lots keep flat boxes; all known raised lots select draping',()=>{
 let all=0,draped=0,raised=0;
 for(const seed of ["dawn","winter","north","Аврора"]){
  world.seed=seed;world.episode={step:1};generate(seed);
  for(const district of urbanDistricts.values())for(const p of district.infill??[]){
   if(!["service","court"].includes(p.kind)||!presentInfill(p))continue;all++;
   const drape=publicLotNeedsDrape(p);draped+=Number(drape);
   const nearby=infillFoundationPlots(p.x-p.w*.5-20,p.x+p.w*.5+20,p.z-p.d*.5-20,p.z+p.d*.5+20);let bad=false;
   for(let x=Math.ceil(p.x-p.w*.5);x<=Math.floor(p.x+p.w*.5);x++)for(let z=Math.ceil(p.z-p.d*.5);z<=Math.floor(p.z+p.d*.5);z++){
    const h=authoredGroundHeight(x,z,terrain(x,z),sites,nearby);if(Math.abs(h)>.1)bad=true;
   }
   if(bad){raised++;expect(drape).toBe(true);}
  }
 }
 expect(raised).toBe(16);expect(draped/all).toBeLessThan(.08);console.log({all,draped,raised});
 if(process.env.DAWN_CITY_PAVING_PROOF)writeFileSync(process.env.DAWN_CITY_PAVING_PROOF+".budget",JSON.stringify({all,draped,raised}));
},180000);
