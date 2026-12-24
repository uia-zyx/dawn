import {expect,test,vi} from "vitest";
const quality=vi.hoisted(()=>({low:false}));
vi.mock("../src/engine/render",()=>({camera:{orthoRight:12,orthoTop:10},get lowPower(){return quality.low;},VoxelBatch:class{mesh={setEnabled(){}};matrices={};capacity=6500;count=0;offset=0;boxes:unknown[][]=[];begin(){this.count=0;this.boxes=[];}box(...args:unknown[]){this.count++;this.boxes.push(args);}end(){}dispose(){}}}));
vi.mock("../src/engine/landscape",()=>({landscape:()=>{},syncStoneMeshes:()=>{}}));
vi.mock("../src/engine/water",()=>({surface:()=>{}}));
vi.mock("../src/engine/plantLayer",()=>({disposePlants:()=>{},plantVisibility:()=>{},rebuildPlants:()=>{}}));
vi.mock("../src/engine/doorView",()=>({drawDoorFrame:()=>{}}));
vi.mock("../src/systems/vehicles",()=>({createCar:()=>({})}));
vi.mock("../src/systems/cityLife",()=>({cityDrivers:[]}));
vi.mock("../src/systems/search",()=>({collect:()=>{}}));
vi.mock("../src/systems/hud",()=>({notify:()=>{}}));
vi.mock("../src/systems/particles",()=>({burst:()=>{}}));
vi.mock("../src/systems/audio",()=>({sound:()=>{}}));
import {chunks,resetWorldChunks,createChunk,rebuildChunk,generatedCars,damage,destroyed,collected} from "../src/engine/world";
import {world} from "../src/engine/state";
import {generate,terrain,roadDistance,cell,excavated,elevation} from "../src/engine/region";


import {legacyBridgeCells,buildLegacyBridgeVisual,type BridgeBox,type BridgeCell} from "../src/engine/legacyBridgeVisual";
import {inferSurface} from "../src/config/pbrSurfaces";
import {footContactSurface,waterDepth,swimming} from "../src/engine/river";
import {writeFileSync} from "node:fs";
const covered=(box:BridgeBox,x:number,z:number)=>Math.abs(x-box.x)<box.w*.5-1e-8&&Math.abs(z-box.z)<box.d*.5-1e-8;
const matches=(p:BridgeBox,q:unknown[])=>[p.x,p.y,p.z,p.w,p.h,p.d,p.color,0,0,0,p.surface].every((v,i)=>q[i]===v);
test('actual legacy metal bridge is one explicit material, narrower boundary rails, exact occupied deck union',()=>{
 world.seed='dawn';world.cars=[];world.drops=[];world.episode={step:3};world.floor=1;world.elapsed=9;
 const snapshots=[];const stats=[];
 for(const low of [false,true]){
  quality.low=low;resetWorldChunks();generatedCars.clear();damage.clear();destroyed.clear();collected.clear();excavated.clear();generate('dawn');
  const cx=Math.floor(-1001.41279/32),cz=Math.floor(-763/32);
  for(let i=cx-1;i<=cx+1;i++)for(let j=cz-1;j<=cz+1;j++)createChunk(i,j,true);
  const all:BridgeBox[]=[];let oldDeck=0,glass=0,metal=0,oldBoxes=0,rails=0,posts=0,newDeck=0,edgeCount=0,area=0;
  for(const c of chunks.values()){
   const cells=legacyBridgeCells(c.ground);expect(c.legacyBridge??[]).toEqual(cells);if(!cells.length)continue;
   const old=c.ground.filter(g=>g[7]);oldBoxes+=old.length;oldDeck+=cells.length;
   for(const p of cells){const material=inferSurface(p.color,1,.08,1);glass+=Number(material==='glass');metal+=Number(material==='metal');expect(p.style).toBe(1);expect(waterDepth(p)).toBe(0);expect(swimming(p)).toBe(false);expect(footContactSurface(p,terrain(p.x,p.z)).bridge).toBe('pavement');expect(Number.isFinite(elevation(p.x,p.z))).toBe(true);}
   const boxes=buildLegacyBridgeVisual(cells,(x,z)=>roadDistance(x,z)>3.6,(x,z)=>excavated.has(cell(x,z)));
   const deck=boxes.filter(p=>p.kind==='deck');newDeck+=deck.length;rails+=boxes.filter(p=>p.kind==='rail').length;posts+=boxes.filter(p=>p.kind==='post').length;
   for(const box of deck){expect(box.surface).toBe('metal');expect(box.y+box.h/2).toBe(.08);area+=box.w*box.d;}
   for(const p of cells)expect(deck.filter(b=>covered(b,p.x,p.z))).toHaveLength(1);
   for(const box of deck)for(let x=box.x-box.w*.5+.5;x<box.x+box.w*.5;x++)for(let z=box.z-box.d*.5+.5;z<box.z+box.d*.5;z++)expect(cells.some(p=>p.x===x&&p.z===z)).toBe(true);
   // Every exposed lateral edge has exactly one contiguous curb and rail;
   // none spans the approach, a non-road hole or a chunk seam.
   const curbs=boxes.filter(p=>p.kind==='rail'&&p.y===.17),tops=boxes.filter(p=>p.kind==='rail'&&p.y===.94);
   for(const p of cells)for(const [dx,dz] of [[-1,0],[1,0],[0,-1],[0,1]])if(roadDistance(p.x+dx,p.z+dz)>3.6){
    const x=p.x+dx*.405,z=p.z+dz*.405;expect(curbs.filter(b=>covered(b,x,z))).toHaveLength(1);expect(tops.filter(b=>covered(b,x,z))).toHaveLength(1);edgeCount++;
   }
   for(const box of boxes.filter(p=>p.kind==='post')){expect(box.surface).toBe('paintedMetal');expect(cells.some(p=>Math.max(Math.abs(p.x-box.x),Math.abs(p.z-box.z))<.5)).toBe(true);}
   rebuildChunk(c);const actual=(c.batch as unknown as {boxes:unknown[][]}).boxes;
   for(const box of boxes)expect(actual.filter(q=>matches(box,q))).toHaveLength(1);
   // Breached-cell parity: never merge through or paint a removed cell;
   // the original gameplay water rule remains authoritative.
   const hole=cells.find(p=>terrain(p.x,p.z).road<1)!;expect(hole).toBeTruthy();const id=cell(hole.x,hole.z);excavated.set(id,1);
   try{const open=buildLegacyBridgeVisual(cells,(x,z)=>roadDistance(x,z)>3.6,(x,z)=>excavated.has(cell(x,z))).filter(p=>p.kind==='deck');expect(open.some(b=>covered(b,hole.x,hole.z))).toBe(false);expect(open.reduce((n,b)=>n+b.w*b.d,0)).toBe(cells.length-1);expect(waterDepth(hole)).toBeGreaterThan(0);expect(swimming(hole)).toBe(true);expect(footContactSurface(hole,terrain(hole.x,hole.z)).water).toBe(true);}finally{excavated.delete(id);}
   all.push(...boxes);
  }
  expect({oldDeck,glass,metal,area}).toEqual({oldDeck:242,glass:191,metal:51,area:242});expect(newDeck).toBeLessThan(oldDeck);expect(all.length).toBeLessThan(oldBoxes);
  stats.push({low,oldDeck,glass,metal,oldBoxes,newDeck,rails,posts,edgeCount,area,boxes:all.length});snapshots.push(all);
 }
 expect(snapshots[0]).toEqual(snapshots[1]);
 if(process.env.DAWN_BRIDGE_VISUAL_OUTPUT)writeFileSync(process.env.DAWN_BRIDGE_VISUAL_OUTPUT,JSON.stringify(stats,null,2));resetWorldChunks();
},180000);

test('mixed style and irregular cells merge only exact occupied solid deck area; wood retains seams',()=>{
 const cells:BridgeCell[]=[{x:.5,z:.5,style:1,color:0x646e73},{x:.5,z:1.5,style:1,color:0x646e73},{x:1.5,z:.5,style:1,color:0x646e73},{x:1.5,z:1.5,style:2,color:0x89857a},{x:2.5,z:1.5,style:0,color:0x936a49}];
 const boxes=buildLegacyBridgeVisual(cells,()=>false,(x,z)=>x===.5&&z===1.5),deck=boxes.filter(p=>p.kind==='deck');
 expect(deck.some(p=>covered(p,.5,1.5))).toBe(false);expect(deck.filter(p=>p.surface==='metal').reduce((n,p)=>n+p.w*p.d,0)).toBe(2);expect(deck.find(p=>p.surface==='concrete')?.w).toBe(1);expect(deck.find(p=>p.surface==='wood')?.w).toBe(.97);expect(deck.find(p=>p.surface==='wood')?.d).toBe(.91);
});
