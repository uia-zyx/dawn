import {expect,test,vi} from "vitest";
const quality=vi.hoisted(()=>({low:false}));
vi.mock("../src/engine/render",async()=>{const {NullEngine}=await import("@babylonjs/core/Engines/nullEngine");const {Scene}=await import("@babylonjs/core/scene");return {scene:new Scene(new NullEngine()),camera:{orthoRight:12,orthoTop:10},get lowPower(){return quality.low;},VoxelBatch:class{mesh={setEnabled(){}};matrices={};capacity=6500;count=0;offset=0;boxes:unknown[][]=[];begin(){this.count=0;this.boxes=[];}box(...args:unknown[]){this.count++;this.boxes.push(args);}end(){}dispose(){}}};});
vi.mock("../src/engine/landscape",()=>({landscape:()=>{},syncStoneMeshes:()=>{}}));
vi.mock("../src/engine/heightFog",async()=>{const {Vector4}=await import("@babylonjs/core/Maths/math.vector");return {heightFogBindings:()=>({mask:null,canopy:null,profile:Vector4.Zero(),grid:Vector4.Zero(),key:Vector4.Zero(),shaft:Vector4.Zero(),canopyGrid:Vector4.Zero()})};});
vi.mock("../src/engine/plantLayer",()=>({disposePlants:()=>{},plantVisibility:()=>{},rebuildPlants:()=>{}}));
vi.mock("../src/engine/doorView",()=>({drawDoorFrame:()=>{}}));
vi.mock("../src/systems/vehicles",()=>({createCar:()=>({})}));
vi.mock("../src/systems/cityLife",()=>({cityDrivers:[]}));
vi.mock("../src/systems/search",()=>({collect:()=>{}}));
vi.mock("../src/systems/hud",()=>({notify:()=>{}}));
vi.mock("../src/systems/particles",()=>({burst:()=>{}}));
vi.mock("../src/systems/audio",()=>({sound:()=>{}}));
import {chunks,resetWorldChunks,createChunk,generatedCars,damage,destroyed,collected} from "../src/engine/world";
import {world} from "../src/engine/state";
import {generate,excavated,groundCorner} from "../src/engine/region";


vi.mock("../src/engine/collision",()=>({damageObject:()=>{},obstacleAt:()=>undefined}));
import {surface,refreshWaterDepth} from "../src/engine/water";
import {excavate} from "../src/systems/excavate";
import {writeFileSync} from "node:fs";
test('actual water mesh optical depth follows existing game excavation and seam in Low/High',()=>{
 world.seed='dawn';world.cars=[];world.drops=[];world.episode=null;world.floor=1;world.elapsed=9;
 quality.low=false;resetWorldChunks();generatedCars.clear();damage.clear();destroyed.clear();collected.clear();excavated.clear();generate('dawn');
 const modes=[];for(const low of [false,true]){
 quality.low=low;resetWorldChunks();generatedCars.clear();damage.clear();destroyed.clear();collected.clear();excavated.clear();generate('dawn');
 const cx=Math.floor(-900.5/32),cz=Math.floor(-973.5/32);
 for(let i=cx-1;i<=cx+1;i++)for(let j=cz-1;j<=cz+1;j++){createChunk(i,j,true);const c=chunks.get(i+','+j)!;surface(c,c.tiles);}
 const target=chunks.get(cx+','+cz)!;expect(target.water).toBeTruthy();
 const pos=target.water!.getVerticesData("position")!,uv=target.water!.getVerticesData("uv")!;
 const before=Array.from(uv),beforePositions=Array.from(pos),beforeIndices=Array.from(target.water!.getIndices()!);world.player.x=-900.5;world.player.z=-973.5;world.player.angle=-Math.PI*.5;world.player.stamina=100;world.player.car=null;
 excavate();
 const after=target.water!.getVerticesData("uv")!,rows=[];
 for(let i=0;i<pos.length/3;i++){
  const x=pos[i*3],z=pos[i*3+2],expected=-.08-(groundCorner(x,z)-.025);
  if(x>=-904&&x<=-902&&z>=-975&&z<=-973)rows.push({x,z,before:before[i*2],after:after[i*2],expected});
 }
 expect(rows).toHaveLength(9);expect(rows.every(r=>r.before<0&&r.after>.4&&Math.abs(r.after-r.expected)<1e-6)).toBe(true);
 expect(Array.from(target.water!.getVerticesData("position")!)).toEqual(beforePositions);
 expect(Array.from(target.water!.getIndices()!)).toEqual(beforeIndices);
 for(let i=0;i<pos.length/3;i++){
  const x=pos[i*3],z=pos[i*3+2],changed=x>=-904&&x<=-902&&z>=-975&&z<=-973;
  expect(after[i*2+1]).toBe(before[i*2+1]);
  if(!changed)expect(after[i*2]).toBe(before[i*2]);
 }
 expect(refreshWaterDepth(target)).toBe(0);
 // A real shared chunk seam vertex must match from either existing water
 // mesh after a second game cut. No new tiles or positions are emitted.
 const duplicates=new Map<string,{c:typeof target,i:number}[]>();
 for(const c of chunks.values())if(c.water){const p=c.water.getVerticesData("position")!;for(let i=0;i<p.length/3;i++){
  const key=p[i*3]+","+p[i*3+2],list=duplicates.get(key)??[];list.push({c,i});duplicates.set(key,list);
 }}
 const seam=[...duplicates].find(([,v])=>v.length===2);expect(seam).toBeTruthy();
 const [sx,sz]=seam![0].split(",").map(Number);
 world.player.x=sx+2.5;world.player.z=sz+.5;world.player.stamina=100;excavate();
 const values=seam![1].map(({c,i})=>c.water!.getVerticesData("uv")![i*2]);
 expect(values[0]).toBe(values[1]);expect(values[0]).toBeCloseTo(-.08-(groundCorner(sx,sz)-.025),6);
 modes.push({rows,seam:seam![0],values});
 }
 expect(modes[0]).toEqual(modes[1]);
 if(process.env.DAWN_WATER_OUTPUT)writeFileSync(process.env.DAWN_WATER_OUTPUT,JSON.stringify(modes,null,2));resetWorldChunks();
},180000);
