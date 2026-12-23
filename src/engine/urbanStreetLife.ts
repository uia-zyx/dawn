import type {CityPlan} from "./urbanPlan";
import type {Point} from "./types";
import {sample} from "./scenery";
export type PocketKind="garden"|"parking"|"market"|"service";
export type StreetPocket=Point&{kind:PocketKind;w:number;d:number;vertical:boolean;roll:number};
type Bounds={x0:number;z0:number};
const overlap=(a:StreetPocket,b:StreetPocket,gap:number)=>Math.abs(a.x-b.x)<(a.w+b.w)*.5+gap&&Math.abs(a.z-b.z)<(a.d+b.d)*.5+gap;
const round=(v:number)=>Math.round(v*4)/4;
/** Shared city furniture budget. Candidates are attached to a real street
 * frontage or to the edge of a walking courtyard, not to the carriageway.
 * Ground and collision validation is supplied by the owning streamed chunk. */
export function streetPockets(seed:number,city:CityPlan,bounds:Bounds,clear:(p:StreetPocket)=>boolean):StreetPocket[]{
 const {x0,z0}=bounds, candidates:StreetPocket[]=[];
 const local=(p:Point)=>Math.floor(p.x/32)===Math.floor(x0/32)&&Math.floor(p.z/32)===Math.floor(z0/32);
 const propose=(x:number,z:number,vertical:boolean,interior=false)=>{
   const p={x:round(x),z:round(z)};
   if(!local(p))return;
   const roll=sample(seed^city.identity.salt,p.x,p.z,14117);
   const kind:PocketKind=interior?(roll>.86?"service":roll>.66?"market":"garden"):roll<.49?"garden":roll<.72?"parking":roll<.86?"market":"service";
   const size:Record<PocketKind,readonly [number,number]>={garden:[5.6,3.8],parking:[6.5,4.2],market:[4.8,3.4],service:[3.0,2.1]};
   const [along,across]=size[kind];
   const w=vertical?across:along,d=vertical?along:across;
   if(p.x-w*.5<x0+.45||p.x+w*.5>x0+31.55||p.z-d*.5<z0+.45||p.z+d*.5>z0+31.55)return;
   candidates.push({...p,kind,vertical,roll,w,d});
 };
 for(const street of city.streets){
   const {a,b}=street;
   if(Math.min(a.x,b.x)>x0+44||Math.max(a.x,b.x)<x0-12||Math.min(a.z,b.z)>z0+44||Math.max(a.z,b.z)<z0-12)continue;
   const vertical=a.x===b.x;
   if(!vertical&&a.z!==b.z)continue;
   const lo=Math.min(vertical?a.z:a.x,vertical?b.z:b.x),hi=Math.max(vertical?a.z:a.x,vertical?b.z:b.x);
   const axis=vertical?a.x:a.z;
   if(hi-lo<24)continue;
   for(let along=lo+11;along<=hi-10;along+=13.5)for(const side of [-1,1]){
     const across=9.10*side;
     propose(vertical?axis+across:along,vertical?along:axis+across,vertical);
   }
 }
 // Green pockets also break up those paved courtyards away from a street.
 for(const b of Object.values(city.blocks)){
   if(b.park||b.yard||b.use==="promenade"||Math.abs(b.x-x0-16)>38||Math.abs(b.z-z0-16)>38)continue;
   const sign=sample(seed,b.x,b.z,14121)<.5?-1:1;
   for(const z of [-11,11])propose(b.x+sign*11,b.z+z,false,true);
 }
 // The old zoning can contain paved non-frontage land where a secondary
 // street never connected. Sample broad open areas as well as street edges;
 // a central plaza can then acquire a landscaped island or a market kiosk
 // while all real roads and established crossings remain empty of obstacles.
 const shift=sample(seed^city.identity.salt,x0,z0,14138);
 for(const u of [7.6,16.0,24.4])for(const v of [7.6,16.0,24.4]){
   const x=x0+u+(sample(seed,x0+u,z0+v,14139)-.5)*2.1;
   const z=z0+v+(sample(seed,x0+u,z0+v,14140)-.5)*2.1;
   propose(x,z,shift>.5,true);
 }
 const unique=new Set<string>(),out:StreetPocket[]=[];
 for(const p of candidates.sort((a,b)=>a.roll-b.roll||a.x-b.x||a.z-b.z)){
   const k=p.x+","+p.z;
   if(unique.has(k))continue;unique.add(k);
   if(out.some(q=>overlap(q,p,1.8))||!clear(p))continue;
   out.push(p);
   // Physical city layout must be independent of graphics quality: these
   // pockets become collidable props and can exist in a player's save.
   if(out.length>=5)break;
 }
 return out;
}
/** Rectangular clearance for protected existing city plots and props. */
export function pocketOverlaps(p:StreetPocket,q:Point&{w:number;d:number},gap=0){
 return Math.abs(p.x-q.x)<(p.w+q.w)*.5+gap&&Math.abs(p.z-q.z)<(p.d+q.d)*.5+gap;
}
