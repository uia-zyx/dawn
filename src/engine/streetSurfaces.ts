import type { CityStreet } from "./urbanPlan";

export const carriageHalf = 3.65;
export const sidewalkHalf = 5.85;
export type Rect = { x0:number; z0:number; x1:number; z1:number };
export type StreetPatch = Rect & { kind:"asphalt"|"pavement"|"line"|"zebra"|"joint"|"curb"|"seam"|"deck"|"bridgeEdge" };
export function intersect(a:Rect,b:Rect):Rect|undefined {
  const x0=Math.max(a.x0,b.x0), z0=Math.max(a.z0,b.z0),
    x1=Math.min(a.x1,b.x1), z1=Math.min(a.z1,b.z1);
  if(x1-x0>1e-6&&z1-z0>1e-6)return {x0,z0,x1,z1};
}
function subtract(a:Rect,b:Rect):Rect[] {
  const cut=intersect(a,b);
  if(!cut)return [a];
  return [
    { ...a,x1:cut.x0 },{ ...a,x0:cut.x1 },
    { x0:cut.x0,x1:cut.x1,z0:a.z0,z1:cut.z0 },
    { x0:cut.x0,x1:cut.x1,z0:cut.z1,z1:a.z1 },
  ].filter(r=>r.x1-r.x0>1e-6&&r.z1-r.z0>1e-6);
}
// All geometry is in world coordinates before clipping, including the paint.
const streetDegrees = new WeakMap<readonly CityStreet[],Map<string,number>>();
export function streetPatches(streets:readonly CityStreet[],bounds:Rect,shore:(x:number,z:number)=>number) {
  const patches:StreetPatch[]=[], filled:Rect[]=[];
  const roads=streets.filter(({a,b})=>intersect({
    x0:Math.min(a.x,b.x)-sidewalkHalf,x1:Math.max(a.x,b.x)+sidewalkHalf,
    z0:Math.min(a.z,b.z)-sidewalkHalf,z1:Math.max(a.z,b.z)+sidewalkHalf,
  },bounds));
  if(!roads.length)return patches;
  let degree=streetDegrees.get(streets);
  if(!degree){
    degree=new Map();
    for (const {a,b} of streets) for(const p of [a,b]) {
      const k=p.x+","+p.z;
      degree.set(k,(degree.get(k)??0)+1);
    }
    streetDegrees.set(streets,degree);
  }
  const add=(quad:Rect,kind:StreetPatch["kind"],solid=false)=>{
    const part=intersect(quad,bounds);
    if(!part)return;
    const visible=solid?filled.reduce((rest,r)=>rest.flatMap(p=>subtract(p,r)),[part]):[part];
    for(const patch of visible)patches.push({...patch,kind});
    if(solid&&visible.length)filled.push(part);
  };
  const rect=(vertical:boolean,axis:number,a:number,b:number,l:number,r:number):Rect=>
    vertical?{x0:axis+l,x1:axis+r,z0:a,z1:b}:{x0:a,x1:b,z0:axis+l,z1:axis+r};
  for(const {a,b} of roads){
    const v=a.x===b.x, axis=v?a.x:a.z, lo=Math.min(v?a.z:a.x,v?b.z:b.x),hi=Math.max(v?a.z:a.x,v?b.z:b.x);
    add(rect(v,axis,lo-carriageHalf,hi+carriageHalf,-carriageHalf,carriageHalf),"asphalt",true);
  }
  // Paint and parapet run only on the union of the planned deck. At a
  // junction an arm stays open, even if the junction happens to be over water.
  const carriage=roads.map(({a,b})=>{
    const v=a.x===b.x;
    return rect(v,v?a.x:a.z,Math.min(v?a.z:a.x,v?b.z:b.x)-carriageHalf,
      Math.max(v?a.z:a.x,v?b.z:b.x)+carriageHalf,-carriageHalf,carriageHalf);
  });
  const deckCovered:Rect[]=[], edgeCovered:Rect[]=[];
  const addUnion=(quad:Rect,kind:"deck"|"bridgeEdge",covered:Rect[])=>{
    const clip=intersect(quad,bounds);
    if(!clip)return;
    for(const span of covered.reduce((p,r)=>p.flatMap(x=>subtract(x,r)),[clip]))add(span,kind);
    covered.push(clip);
  };
  for(const {a,b,main} of roads){
    const v=a.x===b.x, axis=v?a.x:a.z, lo=Math.min(v?a.z:a.x,v?b.z:b.x),hi=Math.max(v?a.z:a.x,v?b.z:b.x);
    const dry=(s:number,l:number)=>v?shore(axis+l,s):shore(s,axis+l);
    // Merge consecutive metre samples before clipping so longer wet sections
    // cost a handful of quads, not one overlap test and one face per metre.
    const from=Math.max(lo-carriageHalf,Math.floor(v?bounds.z0:bounds.x0));
    const to=Math.min(hi+carriageHalf,Math.ceil(v?bounds.z1:bounds.x1));
    const runs=(wet:(s:number)=>boolean,emit:(left:number,right:number)=>void)=>{
      let start:number|undefined;
      for(let s=Math.floor(from);s<to;s++){
        const left=Math.max(s,lo-carriageHalf),right=Math.min(s+1,hi+carriageHalf);
        if(right<=left)continue;
        if(wet((left+right)/2))start??=left;
        else if(start!==undefined){emit(start,left);start=undefined;}
      }
      if(start!==undefined)emit(start,to);
    };
    runs(s=>[-3.3,0,3.3].some(l=>dry(s,l)<.28),(left,right)=>
      addUnion(rect(v,axis,left,right,-carriageHalf,carriageHalf),"deck",deckCovered));
    for(const sign of [-1,1])runs(s=>dry(s,sign*4.15)<.28,(left,right)=>{
      const edge=sign*carriageHalf;
      const margin=rect(v,axis,left,right,Math.min(edge+sign*.035,edge+sign*.25),
        Math.max(edge+sign*.035,edge+sign*.25));
      const outside=carriage.reduce((parts,road)=>parts.flatMap(p=>subtract(p,road)),[margin]);
      for(const open of outside) {
        const start=v?open.z0:open.x0,end=v?open.z1:open.x1;
        addUnion(rect(v,axis,start,end,sign<0?edge:edge-.23,sign<0?edge+.23:edge),"bridgeEdge",edgeCovered);
      }
    });
    for(const sign of [-1,1]){
      const left=sign<0?-sidewalkHalf:-.25,right=sign<0?.25:sidewalkHalf;
      // Wet stretches keep only the actual drivable deck, not floating pavers.
      let run:number|undefined;
      const end=hi+sidewalkHalf;
      for(let s=lo-sidewalkHalf;s<end;s+=1){
        const next=Math.min(s+1,end);
        if([s,(s+next)/2,next].every(at=>[3.72,4.76,sidewalkHalf-.05].every(l=>dry(at,sign*l)>.34))){
          run??=s;
          if(next<end)continue;
          add(rect(v,axis,run,next,left,right),"pavement",true);
        }else if(run!==undefined)add(rect(v,axis,run,s,left,right),"pavement",true);
        run=undefined;
      }
    }
    if(main)for(let s=lo+9;s+2.6<hi-8.5;s+=6.5)
      add(rect(v,axis,s,s+2.6,-.067,.067),"line");
    for(const [p,sign] of [[a,1],[b,-1]] as const){
      const k=p.x+","+p.z;
      if((degree.get(k)??0)<3||shore(p.x,p.z)<1.25)continue;
      const from=(v?p.z:p.x)+Math.sign((v?b.z-a.z:b.x-a.x))*sign*5.2;
      if([-3,-1.5,0,1.5,3].some(l=>dry(from,l)<.75))continue;
      for(let l=-3;l<3;l+=.74)add(rect(v,axis,from-.54,from+.54,l,l+.30),"zebra");
      const toward=Math.sign((v?b.z-a.z:b.x-a.x))*sign;
      const stop=from+toward*1.08;
      add(rect(v,axis,stop-.065,stop+.065,toward>0?.2:-3.24,toward>0?3.24:-.2),"joint");
    }
  }
  // Fine joints and the curb meet at clipped polygon borders; they are not
  // separate raised blocks and don't cast squares on the asphalt.
  for(const paving of patches.filter(p=>p.kind==="pavement")){
    const vertical=paving.z1-paving.z0>paving.x1-paving.x0;
    const min=vertical?paving.z0:paving.x0,max=vertical?paving.z1:paving.x1;
    const cross=vertical?[paving.x0,paving.x1]:[paving.z0,paving.z1];
    if(cross[1]-cross[0]<.16)continue;
    for(let i=Math.ceil(min/1.8)*1.8;i<max-.025;i+=1.8){
      if(i<min+.025)continue;
      add(rect(vertical,0,i,i+.026,cross[0]+.025,cross[1]-.025),"seam");
    }
  }
  for(const {a,b} of roads){
    const v=a.x===b.x,axis=v?a.x:a.z,lo=Math.min(v?a.z:a.x,v?b.z:b.x),hi=Math.max(v?a.z:a.x,v?b.z:b.x);
    for(const sign of [-1,1]){
      const curb=rect(v,axis,lo+sidewalkHalf,hi-sidewalkHalf,
        sign<0?-carriageHalf-.15:carriageHalf,
        sign<0?-carriageHalf:carriageHalf+.15);
      // Paint the curb only where the corresponding sidewalk exists.
      for(const patch of patches.filter(p=>p.kind==="pavement")){
        const band=intersect(curb,patch);
        if(band)add(band,"curb");
      }
    }
  }
  return patches;
}
