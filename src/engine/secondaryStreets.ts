import type { Point } from "./types";
import type { CityPlan, CityStreet } from "./urbanPlan";
import { sample } from "./scenery";

type Existing = Point & { radius:number; kind:number;access?:Point[] };
export type StreetRole = "dogleg"|"loop"|"spur";
export type SecondaryStreet = {role:StreetRole; name:string; paths:Point[]};
type Mode = { scale:number; bends:number; additions:number; terminal:boolean; nickname:string };
const modes:Record<string,Mode>={
  municipal:{scale:10,bends:9,additions:4,terminal:false,nickname:"Каменные проезды"},
  rail:{scale:13,bends:5,additions:5,terminal:true,nickname:"Деповские переулки"},
  water:{scale:11,bends:6,additions:4,terminal:false,nickname:"Береговые проезды"},
  garden:{scale:10,bends:5,additions:6,terminal:true,nickname:"Липовые переулки"},
  industry:{scale:14,bends:6,additions:6,terminal:true,nickname:"Складские проезды"},
  glass:{scale:12,bends:7,additions:5,terminal:false,nickname:"Деловые проезды"},
};
const same=(a:Point,b:Point)=>a.x===b.x&&a.z===b.z;
const norm=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.z-b.z);
const sq=(a:Point,b:Point)=>Math.max(Math.abs(a.x-b.x),Math.abs(a.z-b.z));
const lerp=(a:Point,b:Point,t:number)=>({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t});
const axisDist=(p:Point,s:CityStreet)=>Math.hypot(
  Math.max(Math.min(s.a.x,s.b.x)-p.x,0,p.x-Math.max(s.a.x,s.b.x)),
  Math.max(Math.min(s.a.z,s.b.z)-p.z,0,p.z-Math.max(s.a.z,s.b.z)),
);
function within(p:Point,s:CityStreet,margin=0){
  return axisDist(p,s)<=margin;
}
const tile=32;
const cellOf=(x:number,z:number)=>Math.floor(x/tile)+","+Math.floor(z/tile);
type Buckets<T>=Map<string,T[]>;
function indexBox<T>(grid:Buckets<T>,entry:T,x0:number,z0:number,x1:number,z1:number){
  for(let i=Math.floor(x0/tile);i<=Math.floor(x1/tile);i++)for(let j=Math.floor(z0/tile);j<=Math.floor(z1/tile);j++){
    const tag=i+","+j,row=grid.get(tag);
    if(row)row.push(entry);else grid.set(tag,[entry]);
  }
}
function someIn<T>(grid:Buckets<T>,x0:number,z0:number,x1:number,z1:number,ok:(v:T)=>boolean){
  for(let i=Math.floor(x0/tile);i<=Math.floor(x1/tile);i++)for(let j=Math.floor(z0/tile);j<=Math.floor(z1/tile);j++)
    if(grid.get(i+","+j)?.some(ok))return true;
  return false;
}
function edgeCovers(a:Point,b:Point,s:CityStreet){return within(a,s,.01)&&within(b,s,.01);}
function cut(streets:CityStreet[],s:CityStreet,at:Point){
  const i=streets.indexOf(s);
  if(i>=0&&!same(at,s.a)&&!same(at,s.b))
    streets.splice(i,1,{...s,b:at},{...s,a:at});
}
export function shapeSecondaryStreets(plan:CityPlan,seed:number,existing:readonly Existing[],
  shore:(x:number,z:number)=>number,oldRoad:(x:number,z:number)=>number):SecondaryStreet[] {
  const identity=plan.identity;
  const config=modes[identity.id];
  const metro=plan.kind==="metro", target=metro?config.bends:Math.max(3,config.bends-4);
  const former=plan.streets.slice();
  const results:SecondaryStreet[]=[];
  const plots:(Point&{radius:number;kind?:number})[]=[...existing,...plan.lots,...plan.parks.map(p=>({...p,radius:p.radius-.3,kind:5})),
    ...Object.values(plan.yards??{}).map(p=>({...p,radius:Math.max(p.wid,p.dep),kind:5})),
    ...(plan.stops??[]).map(p=>({...p,radius:3.3,kind:5})),
    ...(plan.signature?[{...plan.signature,radius:4.7,kind:5}]:[])];
  const accessGrid:Buckets<readonly [Point,Point]>=new Map(),seenAccess=new Set<string>();
  for(const plot of [...plan.lots,...existing]){
    for(let i=1;i<(plot.access?.length??0);i++){
      const a=plot.access![i-1],b=plot.access![i],key=a.x+","+a.z+":"+b.x+","+b.z;
      if(seenAccess.has(key))continue;
      seenAccess.add(key);
      indexBox(accessGrid,[a,b],a.x,a.z,a.x,a.z);
    }
  }
  const usesAccess=(s:CityStreet)=>someIn(accessGrid,Math.min(s.a.x,s.b.x)-.011,Math.min(s.a.z,s.b.z)-.011,
    Math.max(s.a.x,s.b.x)+.011,Math.max(s.a.z,s.b.z)+.011,([a,b])=>edgeCovers(a,b,s));
  const plotGrid:Buckets<(typeof plots)[number]>=new Map();
  for(const p of plots){
    const m=p.radius+(p.kind===0?18:6.25);
    indexBox(plotGrid,p,p.x-m,p.z-m,p.x+m,p.z+m);
  }
  let roadsDirty=true,roadGrid:Buckets<CityStreet>=new Map();
  const nearRoad=(p:Point,ignore:CityStreet[])=>{
    if(roadsDirty){
      roadGrid=new Map();
      for(const s of plan.streets)indexBox(roadGrid,s,Math.min(s.a.x,s.b.x)-9.65,Math.min(s.a.z,s.b.z)-9.65,
        Math.max(s.a.x,s.b.x)+9.65,Math.max(s.a.z,s.b.z)+9.65);
      roadsDirty=false;
    }
    return roadGrid.get(cellOf(p.x,p.z))?.some(s=>!ignore.includes(s)&&within(p,s,9.65));
  };
  const grid=(p:Point)=> Number.isInteger((p.x-plan.hub.x)/plan.step)&&Number.isInteger((p.z-plan.hub.z)/plan.step);
  const tested=(p:Point,q:Point)=>Math.max(Math.abs(q.x-p.x),Math.abs(q.z-p.z));
  const kseed=seed^identity.salt;
  const rand=(p:Point,n:number)=>sample(kseed,p.x,p.z,n);
  const districtBorder=plan.extent-7;
  const inTown=(p:Point)=>sq(p,plan.hub)<districtBorder;
  const dryCache=new Map<string,boolean>();
  const computeDry=(p:Point,q:Point)=>{
    const l=norm(p,q),n=Math.ceil(l/2.0);
    const vertical=p.x===q.x;
    for(let i=0;i<=n;i++){
      const m=lerp(p,q,i/n);
      // Do not move old bridge approaches, and never replace them with a
      // shortcut that appears over a river or clips a sidewalk into a bank.
      for(const q0 of [-5.5,0,5.5])
        if(shore(m.x+(vertical?q0:0),m.z+(vertical?0:q0))<2.1)return false;
    }
    return true;
  };
  const drySegment=(p:Point,q:Point)=>{
    const key=p.x+","+p.z+":"+q.x+","+q.z,known=dryCache.get(key);
    if(known!==undefined)return known;
    const value=computeDry(p,q);
    dryCache.set(key,value);
    return value;
  };
  const without=(old:CityStreet[],put:CityStreet)=>old.filter(p=>p!==put);
  const safe=(path:Point[],ignore:CityStreet[],anchors:Point[])=>{
    if(path.length<2||path.some(p=>!inTown(p)))return false;
    for(let j=1;j<path.length;j++){
      const a=path[j-1],b=path[j],len=norm(a,b);
      if(len<8.5||tested(a,b)!==len)return false;
      const x0=Math.min(a.x,b.x),x1=Math.max(a.x,b.x),z0=Math.min(a.z,b.z),z1=Math.max(a.z,b.z);
      if(someIn(plotGrid,x0,z0,x1,z1,s=>{
        // Footprints are rectangular, not circles around their centers.
        const margin=s.radius+(s.kind===0?18:6.25);
        return s.x>x0-margin&&s.x<x1+margin&&s.z>z0-margin&&s.z<z1+margin;
      }))return false;
      const n=Math.ceil(len/2.0);
      for(let i=0;i<=n;i++){
        const p=lerp(a,b,i/n);
        if(anchors.some(q=>norm(p,q)<=8.2))continue;
        if(nearRoad(p,ignore)||oldRoad(p.x,p.z)<4.4)return false;
      }
    }
    return path.slice(1).every((b,i)=>drySegment(path[i],b));
  };
  const insert=(path:Point[],role:StreetRole)=>{
    for(let i=1;i<path.length;i++)plan.streets.push({a:path[i-1],b:path[i],main:false,role});
    roadsDirty=true;
    results.push({role,name:role==="loop"?"Объезд площади":role==="spur"?"Служебный тупик":config.nickname,paths:path});
  };
  const getEdges=(items:CityStreet[])=>items.filter(s=>!s.main&&grid(s.a)&&grid(s.b)&&norm(s.a,s.b)===plan.step);
  // Favor the interior but don't let rewiring all concentrate in one block.
  const sorted=getEdges(former).sort((a,b)=>
    (norm(a.a,plan.hub)+norm(a.b,plan.hub))*.15+80*rand(a.a,9927)
      -(norm(b.a,plan.hub)+norm(b.b,plan.hub))*.15-80*rand(b.a,9927));
  for(const s of sorted){
    if(results.length>=target)break;
    if(!plan.streets.includes(s)||usesAccess(s)||
      results.some(r=>r.paths.some(p=>norm(p,lerp(s.a,s.b,.5))<43))||!drySegment(s.a,s.b))continue;
    const vertical=s.a.x===s.b.x,l=norm(s.a,s.b);
    const m=Math.round(10+rand(s.b,9928)*5),n=Math.round(l-(10+rand(s.a,9929)*5));
    const a=lerp(s.a,s.b,m/l),b=lerp(s.a,s.b,n/l);
    let direction=rand(s.a,9930)>.5?1:-1;
    for(let attempt=0;attempt<2;attempt++,direction*=-1){
      const offset=direction*(config.scale+Math.floor(rand(s.b,9931)*3));
      const q=vertical?{x:a.x+offset,z:a.z}:{x:a.x,z:a.z+offset};
      const r=vertical?{x:b.x+offset,z:b.z}:{x:b.x,z:b.z+offset};
      const path=[s.a,a,q,r,b,s.b];
      if(!safe(path,[s],[s.a,s.b]))continue;
      plan.streets=without(plan.streets,s);
      insert(path,"dogleg");
      break;
    }
  }

  let additions=0;
  for(const base of sorted){
    if(additions>=(metro?config.additions:Math.max(2,config.additions-2)))break;
    if(!plan.streets.includes(base))continue;
    const midpoint=lerp(base.a,base.b,.5);
    if(results.some(s=>s.paths.some(p=>norm(midpoint,p)<39))||!drySegment(base.a,base.b))continue;
    const vertical=base.a.x===base.b.x;
    const side=rand(midpoint,9932)>.5?1:-1,roll=rand(midpoint,9933);
    const local=(u:number,v:number)=>vertical?{x:midpoint.x+v,z:midpoint.z+u}:{x:midpoint.x+u,z:midpoint.z+v};
    for(const dir of [side,-side]){
      const push=dir*Math.floor(config.scale+4+rand(midpoint,9934)*8);
      const left=local(-13,0), right=local(13,0);
      const spur=config.terminal&&roll>.31||!config.terminal&&roll>.76;
      const path=spur?[left,local(-13,push),local(1,push)]:[left,local(-13,push),local(13,push),right];
      // The first and last 8 m naturally join the existing base. The
      // in-block sections may not touch other roads, housing or park props.
      if(!safe(path,[],[left,right]))continue;
      cut(plan.streets,base,left);
      if(!spur){
        const continuation=plan.streets.find(s=>within(right,s,.001)&&!(same(s.a,right)||same(s.b,right)));
        if(!continuation)break;
        cut(plan.streets,continuation,right);
      }
      insert(path,spur?"spur":"loop");
      additions++;
      break;
    }
  }
  return results;
}
