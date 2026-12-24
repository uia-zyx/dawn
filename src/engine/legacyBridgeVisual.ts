import type {SurfaceFamily} from "../config/pbrSurfaces";
export type BridgeStyle=0|1|2;
export type BridgeCell={x:number;z:number;style:BridgeStyle;color:number};
export type BridgeBox={x:number;y:number;z:number;w:number;h:number;d:number;color:number;surface:SurfaceFamily;kind:"deck"|"rail"|"post"};
const key=(x:number,z:number)=>`${x},${z}`;
const deckColor=[0x936a49,0x646e73,0x89857a] as const;
const deckMaterial:SurfaceFamily[]=["wood","metal","concrete"];
/** The eighth field tags only legacy bridge ground records, so the existing
 * 2D fallback continues reading the exact same first seven fields. */
export function legacyBridgeCells(ground:readonly number[][]):BridgeCell[]{
 return ground.filter(g=>g[7]>=1&&g[7]<=3&&g[1]===.04&&g[4]===.08)
  .map(g=>({x:g[0],z:g[2],style:(g[7]-1) as BridgeStyle,color:g[6]}));
}
/** Build only the already-occupied deck union. Solid cells share the same
 * top elevation; never fill a missing/destroyed cell or combine styles. */
export function buildLegacyBridgeVisual(cells:readonly BridgeCell[],outsideRoad:(x:number,z:number)=>boolean,
 removed:(x:number,z:number)=>boolean):BridgeBox[]{
 const active=cells.filter(c=>!removed(c.x,c.z)).sort((a,b)=>a.x-b.x||a.z-b.z),result:BridgeBox[]=[];
 const remaining=new Map(active.map(c=>[key(c.x,c.z),c]));
 const add=(x:number,y:number,z:number,w:number,h:number,d:number,color:number,surface:SurfaceFamily,kind:BridgeBox["kind"])=>
  result.push({x,y,z,w,h,d,color,surface,kind});
 for(const c of active){
  if(!remaining.has(key(c.x,c.z)))continue;
  if(c.style===0){ // intentional timber plank seams are retained
   add(c.x,.04,c.z,.97,.08,.91,c.color,"wood","deck");remaining.delete(key(c.x,c.z));continue;
  }
  let nz=1,nx=1;
  const same=(x:number,z:number)=>remaining.get(key(x,z))?.style===c.style;
  while(same(c.x,c.z+nz))nz++;
  while(Array.from({length:nz},(_,j)=>same(c.x+nx,c.z+j)).every(Boolean))nx++;
  for(let i=0;i<nx;i++)for(let j=0;j<nz;j++)remaining.delete(key(c.x+i,c.z+j));
  add(c.x+(nx-1)*.5,.04,c.z+(nz-1)*.5,nx,.08,nz,deckColor[c.style],deckMaterial[c.style],"deck");
 }
 // Exposed road edge only: do not put a railing across a dry approach,
 // junction, chunk seam or excavated hole. Each edge belongs to one cell.
 const lines=new Map<string,{vertical:boolean;fixed:number;side:number;style:BridgeStyle;starts:number[]}>();
 for(const c of active)for(const [dx,dz] of [[-1,0],[1,0],[0,-1],[0,1]]){
  if(!outsideRoad(c.x+dx,c.z+dz))continue;
  const vertical=dx!==0,side=vertical?dx:dz,fixed=(vertical?c.x:c.z)+side*.5,start=(vertical?c.z:c.x)-.5;
  const id=`${vertical},${fixed},${side},${c.style}`;
  let line=lines.get(id);if(!line){line={vertical,fixed,side,style:c.style,starts:[]};lines.set(id,line);}
  line.starts.push(start);
 }
 for(const {vertical,fixed,side,style,starts} of lines.values()){
  starts.sort((a,b)=>a-b);
  const rail=(from:number,to:number)=>{
   const long=to-from,center=(from+to)*.5,edge=fixed-side*.095;
   const box=(along:number,y:number,width:number,h:number,length:number,color:number,material:SurfaceFamily,kind:BridgeBox["kind"])=>
    add(vertical?edge:along,y,vertical?along:edge,vertical?width:length,h,vertical?length:width,color,material,kind);
   if(style===2){box(center,.38,.19,.60,long,0xaaa79c,"concrete","rail");return;}
   const mat=style===1?"paintedMetal":"wood",color=style===1?0x973e28:0xd9ba84;
   box(center,.17,.19,.18,long,color,mat,"rail");
   box(center,.94,.13,.12,long,style===1?0x883729:0x9f7446,mat,"rail");
   // Anchored world phase; a run's end is open so adjacent chunks never
   // duplicate a post. The thin continuous rail still owns every edge.
   for(let p=Math.ceil((from-.5)/3)*3+.5;p<to-1e-8;p+=3)box(p,.55,.13,.94,.13,style===1?0xbd5033:0x806344,mat,"post");
  };
  let from=starts[0],to=from+1;
  for(const s of starts.slice(1)){if(Math.abs(s-to)<1e-8)to=s+1;else{rail(from,to);from=s;to=s+1;}}
  rail(from,to);
 }
 return result;
}
