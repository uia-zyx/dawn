import { planInfill, type Infill } from "./urbanInfill";
import { shapeSecondaryStreets, type StreetRole, type SecondaryStreet } from "./secondaryStreets";
import { settlementName } from "./settlementNames";
import { cityIdentity, signaturePoint, type CityIdentity } from "./urbanDecay";
import { planAmenities, type CityStop, type NeighborhoodYard } from "./cityAmenities";
import { authorDistrict, type AuthoredDistrict } from "./authoredDistrict";
import type { Point } from "./types";
import { sample } from "./scenery";

export type UrbanClass = "metro" | "town";
export type Landmark = "office" | "apartments" | "airfield" | "relay" | "base";
export type UrbanLot = Point & { radius:number; floors:number; landmark:"office"|"apartments"; access:Point[] };
export type CityPark = Point & { radius:number; name:string };
export type CityBlock = Point & { use:"courtyard"|"plaza"|"promenade"; park?:CityPark; yard?:NeighborhoodYard; zone?:"residential"|"commerce"|"industrial"|"civic"|"green" };
export type CityStreet = { a:Point; b:Point; main:boolean; role?:StreetRole };
export type CityPlan = {
  id:string; kind:UrbanClass; name:string; hub:Point; extent:number; step:number; identity:CityIdentity; signature?:Point;
  streets:CityStreet[]; parks:CityPark[]; lots:UrbanLot[]; blocks:Record<string,CityBlock>; authored?:AuthoredDistrict; yards?:Record<string,NeighborhoodYard>; stops?:CityStop[]; secondary?:SecondaryStreet[]; openingStreets?:readonly CityStreet[]; infill?:readonly Infill[];
};
type ExistingSite = Point & { radius:number; kind:number;access?:Point[] };
const taxicab=(a:Point,b:Point)=>Math.abs(a.x-b.x)+Math.abs(a.z-b.z);
const sq=(a:Point,b:Point)=>Math.max(Math.abs(a.x-b.x),Math.abs(a.z-b.z));
const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));
const dot=(x:number,z:number)=>x+","+z;
export function cityClass(seed:number,a:number,b:number):UrbanClass|undefined{
  if(Math.abs(a)<=1&&Math.abs(b)<=1&&Math.abs(a)+Math.abs(b)<=1)return "metro";
  return (a%3===0&&b%3===0)||sample(seed,a,b,6701)<.38?"town":undefined;
}
const quarters=["Центр","Северный квартал","Западный квартал","Восточный квартал","Южный квартал"];
const parkNames=["Сквер железнодорожников","Парк у пруда","Яблоневый сквер","Парк Маяк","Сад трамвайщиков","Парк Тихий"];
export function planCity(seed:number,a:number,b:number,hub:Point,kind:UrbanClass,
  existing:readonly ExistingSite[], shore:(x:number,z:number)=>number, oldRoad:(x:number,z:number)=>number):CityPlan {
  const centre=!a&&!b;
  const step=kind==="metro"?50:47;
  const n=kind==="metro"?(centre?7:6):3;
  const name=kind==="metro" ? "Североречье · "+quarters[centre?0:a<0?2:a>0?3:b<0?1:4] :
    settlementName(seed,a,b,"town");
  const at=(i:number,j:number):Point=>({x:hub.x+i*step,z:hub.z+j*step});
  const streets:CityStreet[]=[];
  // Statutory entrances/street corridors of the existing seeded region are not moved:
  // old saves, stations, and scripts continue to use exactly the same coordinates.
  const allowed=(p:Point,q:Point)=>!existing.some(s=>{
    const d=s.radius+(s.kind===0?18:5.7);
    return s.x>Math.min(p.x,q.x)-d&&s.x<Math.max(p.x,q.x)+d&&
      s.z>Math.min(p.z,q.z)-d&&s.z<Math.max(p.z,q.z)+d;
  });
  const queued=[at(0,0)];
  const seen=new Set<string>([dot(hub.x,hub.z)]);
  const made=new Set<string>();
  const parent=new Map<string,Point>();
  for(let k=0;k<queued.length;k++){
    const p=queued[k];
    for(const [x,z] of [[step,0],[-step,0],[0,step],[0,-step]]){
      const q={x:p.x+x,z:p.z+z};
      if(sq(q,hub)>n*step||!allowed(p,q))continue;
      // Towns can skip broad water, while the capital uses the same
      // physical bridge decking as highways to connect both banks.
      if(kind==="town"&&[-0.5,-.25,0,.25,.5]
        .filter(f=>shore((p.x+q.x)/2+x*f,(p.z+q.z)/2+z*f)<-2).length>=4)continue;
      const k1=dot(p.x,p.z),k2=dot(q.x,q.z),id=k1<k2?k1+"|"+k2:k2+"|"+k1;
      if(!made.has(id)){
        made.add(id);
        const main=(x!==0&&p.z===hub.z)||(z!==0&&p.x===hub.x);
        streets.push({a:p,b:q,main});
      }
      if(!seen.has(k2)){seen.add(k2);queued.push(q);parent.set(k2,p);}
    }
  }
  const available=(p:Point,r:number,extra=0)=>{
    if(Math.hypot(p.x,p.z)<17||existing.some(s=>sq(p,s)<s.radius+r+3+extra+(s.kind===0?12:0)))return false;
    for(const dx of [-r,0,r])for(const dz of [-r,0,r]){
      if(shore(p.x+dx,p.z+dz)<1.9||oldRoad(p.x+dx,p.z+dz)<4.8)return false;
    }
    return true;
  };
  const namesUsed=new Set<string>();
  const parks:CityPark[]=[];
  const lots:UrbanLot[]=[];
  const blocks:Record<string,CityBlock>={};
  for(let i=-n;i<n;i++)for(let j=-n;j<n;j++){
    const p=at(i+.5,j+.5), roll=sample(seed,a*47+i,b*47+j,6710);
    const ends=[at(i,j),at(i+1,j),at(i,j+1),at(i+1,j+1)];
    const frontage=ends.reduce((n,e,k)=>n+[1,2].filter(d=>{
      const q=ends[k^d], k1=dot(e.x,e.z),k2=dot(q.x,q.z);
      return taxicab(e,q)===step&&made.has(k1<k2?k1+"|"+k2:k2+"|"+k1);
    }).length,0)/2;
    if(!frontage)continue;
    const blockKey=dot(i,j);
    if(frontage>=2)blocks[blockKey]={...p,use:"courtyard"};
    if(roll<.36&&available(p,15)&&parks.every(q=>sq(p,q)>=step)){
      const ix=Math.floor(sample(seed,a*47+i,b*47+j,6708)*parkNames.length);
      const base=parkNames[ix];
      const label=namesUsed.has(base)?base+" · "+(parks.length+1):base;
      namesUsed.add(label);
      const park={...p,radius:16,name:label};
      parks.push(park);
      blocks[blockKey]={...p,use:"promenade",park};
      continue;
    }
    const prevLots=lots.length;
    const southWest=at(i,j+1), southEast=at(i+1,j+1);
    const k1=dot(southWest.x,southWest.z), k2=dot(southEast.x,southEast.z);
    if(!made.has(k1<k2?k1+"|"+k2:k2+"|"+k1))continue;
    // Two plots share a real south-facing frontage; each door is linked to
    // the same visited road tree that joins the main sector arterial hub.
    const stagger=sample(seed,a*47+i,b*47+j,6721)>.55 ? 1.8 : 0;
    for(const side of [-1,1]){
      const q={x:Math.floor(p.x+side*10.8)+.5,z:Math.floor(p.z+side*stagger)+.5};
      const value=sample(seed,Math.floor(q.x),Math.floor(q.z),6714);
      const radius=kind==="metro"?(value>.25?8:6):6;
      if(!available(q,radius)||lots.some(l=>sq(l,q)<l.radius+radius+2)||parks.some(v=>sq(v,q)<v.radius+radius+1))continue;
      if([q.z+radius+1,(q.z+radius+southWest.z)/2,southWest.z].some(z=>shore(q.x,z)<.5))continue;
      const office=value<.24&&kind==="metro"||kind==="town"&&value<.10;
      const floors=kind==="metro" ? (office?4+Math.floor(value*11):5+Math.floor(value*5)) : 2+Math.floor(value*3);
      let node:Point|undefined=side<0?southWest:southEast;
      const access:Point[]=[{x:q.x,z:q.z+radius+1},{x:q.x,z:southWest.z}];
      while(node){access.push(node);node=parent.get(dot(node.x,node.z));}
      lots.push({...q,radius,floors,access,landmark:office?"office":"apartments"});
    }
    if(lots.length>prevLots)blocks[blockKey]={...p,use:"courtyard"};
    else if(frontage>=3&&roll>.45&&available(p,9)) blocks[blockKey]={...p,use:"plaza"};
  }
  if(kind==="metro" && lots.length&&!lots.some(l=>l.landmark==="office")){
    const closest=lots.reduce((a,b)=>taxicab(a,hub)<taxicab(b,hub)?a:b);
    closest.landmark="office";
  }
  const plan:CityPlan={id:dot(a,b),kind,name,hub,extent:n*step+15,step,streets,parks,lots,blocks,identity:cityIdentity(seed,a,b)};
  authorDistrict(plan,shore,oldRoad,existing);
  if(kind==="metro"){
    Object.assign(plan,planAmenities(seed,plan,existing,shore,oldRoad));
    for(const [key,yard] of Object.entries(plan.yards??{}))plan.blocks[key].yard=yard;
  }
  plan.signature=signaturePoint(plan,plan.identity,p=>shore(p.x,p.z)>4&&oldRoad(p.x,p.z)>2.5&&
    [...existing,...lots].every(s=>sq(p,s)>s.radius+4.0)&&
    Object.values(plan.yards??{}).every(s=>sq(p,s)>Math.max(s.wid,s.dep)+2.4)&&
    (plan.stops??[]).every(s=>sq(p,s)>5.1));
  // Classify actual lots in the preserved blocks. Land-use labels are not
  // a separate map painted over occupied yards or empty countryside.
  const lotsByBlock=new Map<string,UrbanLot[]>();
  for(const s of lots){
    const tag=dot(Math.floor((s.x-hub.x)/step),Math.floor((s.z-hub.z)/step));
    const list=lotsByBlock.get(tag);
    if(list)list.push(s);else lotsByBlock.set(tag,[s]);
  }
  for(const [tag,block] of Object.entries(blocks)){
    const group=lotsByBlock.get(tag)??[];
    const n=existing.some(s=>[0,4,8,9,10,11,12,13].includes(s.kind)&&sq(s,block)<s.radius+step*.48);
    block.zone=block.park?(plan.authored?.x===block.x&&plan.authored?.z===block.z&&plan.authored.name.includes("рынок")?"commerce":"green")
      :group.some(l=>l.landmark==="office")?"commerce":group.length?"residential":n?"industrial":"civic";
  }
  if(centre&&kind==="metro")plan.openingStreets=plan.streets.slice();
  plan.secondary=shapeSecondaryStreets(plan,seed,existing,shore,oldRoad);
  // Presentation geometry is not needed to plan the expedition, build an
  // offscreen sector or sample distant terrain. Compute it once only when
  // a local chunk or a sufficiently zoomed map actually asks for it.
  Object.defineProperty(plan,"infill",{
    configurable:true,
    get(){
      const pieces=planInfill(seed,plan,existing,shore,oldRoad);
      Object.defineProperty(plan,"infill",{value:pieces,enumerable:false});
      return pieces;
    },
  });
  return plan;
}

export const wayDistanceSq=(x:number,z:number,{a,b}:CityStreet)=>{
  const dx=b.x-a.x,dz=b.z-a.z;
  const t=clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1),0,1);
  return (x-a.x-dx*t)**2+(z-a.z-dz*t)**2;
};
export function roadBuckets(plan:CityPlan) {
  const index=new Map<string,CityStreet[]>();
  for(const s of plan.streets){
    for(let i=Math.floor((Math.min(s.a.x,s.b.x)-16)/24);i<=Math.floor((Math.max(s.a.x,s.b.x)+16)/24);i++)
      for(let j=Math.floor((Math.min(s.a.z,s.b.z)-16)/24);j<=Math.floor((Math.max(s.a.z,s.b.z)+16)/24);j++){
        const key=dot(i,j),entry=index.get(key);
        if(entry)entry.push(s);else index.set(key,[s]);
      }
  }
  return index;
}
export function localCityRoadDistance(x:number,z:number,index:Map<string,CityStreet[]>){
  const bucket=index.get(dot(Math.floor(x/24),Math.floor(z/24)));
  if(!bucket)return Infinity;
  let v=Infinity;
  for(const s of bucket)v=Math.min(v,wayDistanceSq(x,z,s));
  return Math.sqrt(v);
}
export function cityBlockAt(plan:CityPlan,x:number,z:number) {
  return plan.blocks[dot(Math.floor((x-plan.hub.x)/plan.step),Math.floor((z-plan.hub.z)/plan.step))];
}
/** Distance outside an existing metro block's paved border. The current
 * missing block and only immediately adjacent grid cells are considered;
 * no extra terrain/noise/road queries or broad feature scans. Deliberately
 * unpaved parts of an existing block and all town wetland rules stay intact. */
export function civicEdgeClearance(plan:Pick<CityPlan,"kind"|"hub"|"step"|"blocks">,x:number,z:number,width:number){
  if(plan.kind!=="metro"||width<=0)return Infinity;
  const step=plan.step,limit=Math.min(width,step),u=x-plan.hub.x,v=z-plan.hub.z;
  const i=Math.floor(u/step),j=Math.floor(v/step);
  if(plan.blocks[dot(i,j)])return Infinity;
  const dx=u-i*step,dz=v-j*step;
  const left=dx<limit?-1:0,right=step-dx<limit?1:0;
  const north=dz<limit?-1:0,south=step-dz<limit?1:0;
  let nearest=Infinity;
  for(let a=left;a<=right;a++)for(let b=north;b<=south;b++){
    if(a===0&&b===0||!plan.blocks[dot(i+a,j+b)])continue;
    nearest=Math.min(nearest,Math.max(a<0?dx:a>0?step-dx:0,b<0?dz:b>0?step-dz:0));
  }
  return nearest;
}
export function cityPark(plan:CityPlan,x:number,z:number){
  const park=cityBlockAt(plan,x,z)?.park;
  return park&&Math.max(Math.abs(x-park.x),Math.abs(z-park.z))<=park.radius?park:undefined;
}
/** Material colour, without a second large baked tile grid in the vertices. */
export function civicPaver(x:number,z:number,surface:"courtyard"|"plaza"|"promenade") {
  const base=surface==="plaza"?0x9d9587:surface==="promenade"?0xa19886:0x85878a;
  // Fine joint/grain geometry belongs to the material shader; continuous
  // small tint variation makes the same stone look weathered, not checkerboard.
  const value=(sample(0x619c,Math.floor(x),Math.floor(z),12)-.5)*5;
  return [16,8,0].reduce((n,k)=>n|(Math.round(((base>>k)&255)+value)<<k),0);
}
export function cityStreetCrossing(plan:CityPlan,x:number,z:number){
  const dx=x-plan.hub.x-Math.round((x-plan.hub.x)/plan.step)*plan.step;
  const dz=z-plan.hub.z-Math.round((z-plan.hub.z)/plan.step)*plan.step;
  const stripes=(lane:number,offset:number)=>Math.abs(lane)<3.15&&Math.abs(offset)>3.35&&Math.abs(offset)<4.8
    &&Math.abs(Math.round(lane*.94)-lane*.94)<.37;
  return stripes(dx,dz)||stripes(dz,dx);
}
