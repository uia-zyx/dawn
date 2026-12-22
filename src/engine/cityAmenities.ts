import type { Point } from "./types";
import { sample } from "./scenery";
import type { CityPlan, CityStreet } from "./urbanPlan";

export type NeighborhoodYard = Point & { use:"play"|"sport"|"garden"; wid:number; dep:number; pathTo:number; name:string };
export type CityStop = Point & { vertical:boolean; side:number; name:string; wait:Point; route:string };
export type CityAmenity=NeighborhoodYard|CityStop;
type Occupied = Point & {radius:number};
const names={
  play:"Детский двор",sport:"Спортивный двор",garden:"Зелёный двор",
};
const transitNames:Record<string,string[]> = {
  "0,0":["Ратуша","Почтамт","Старый рынок","Площадь часов"],
  "-1,0":["Береговая улица","Речной сквер","Набережная","Переправа"],
  "1,0":["Площадь Памяти","Восточные ворота","Тихий переулок","Школьная улица"],
  "0,-1":["Деповская улица","Сад трамвайщиков","Мастерские","Северный бульвар"],
  "0,1":["Городская больница","Южный проспект","Сад медсанчасти","Липовый двор"],
};
const sq=(a:Point,b:Point)=>Math.max(Math.abs(a.x-b.x),Math.abs(a.z-b.z));
const hypot=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.z-b.z);
const distance=(p:Point,s:CityStreet)=>{
  const dx=s.b.x-s.a.x,dz=s.b.z-s.a.z;
  const t=Math.max(0,Math.min(1,((p.x-s.a.x)*dx+(p.z-s.a.z)*dz)/(dx*dx+dz*dz||1)));
  return Math.hypot(p.x-s.a.x-t*dx,p.z-s.a.z-t*dz);
};
export const neighborhoodKey=(plan:CityPlan,x:number,z:number)=>
  Math.floor((x-plan.hub.x)/plan.step)+","+Math.floor((z-plan.hub.z)/plan.step);

export function planAmenities(seed:number,plan:CityPlan,base:readonly Occupied[],
  shore:(x:number,z:number)=>number,oldRoad:(x:number,z:number)=>number) {
  const yards:Record<string,NeighborhoodYard>={},stops:CityStop[]=[];
  if(plan.kind!=="metro")return {yards,stops};
  const occupied=[...base,...plan.lots,...plan.parks];
  const boxClear=(p:Point,hw:number,hd:number,gap:number)=>[-hw,0,hw].every(dx=>[-hd,0,hd].every(dz=>{
    const q={x:p.x+dx,z:p.z+dz};
    return shore(q.x,q.z)>2.0&&!occupied.some(s=>sq(q,s)<s.radius+gap);
  }));
  const residential=plan.lots.filter(p=>p.landmark==="apartments");
  // Select an underused portion of a built courtyard, not an arbitrary rural field.
  // Leave the building frontage and every original access/quest node untouched.
  const uses=["garden","play","sport"] as const;
  const blocks=Object.entries(plan.blocks).filter(([,b])=>b.use==="courtyard")
    .sort(([,a],[,b])=>hypot(a,plan.hub)-hypot(b,plan.hub));
  const overlays:NeighborhoodYard[]=[];
  for(const [key,block] of blocks){
    if(overlays.length>=14||!residential.some(l=>neighborhoodKey(plan,l.x,l.z)===key))continue;
    if(overlays.some(o=>hypot(o,block)<62))continue;
    const north=block.z-plan.step/2;
    const lane=plan.streets.find(s=>s.a.z===north&&s.b.z===north&&
      block.x>=Math.min(s.a.x,s.b.x)&&block.x<=Math.max(s.a.x,s.b.x));
    if(!lane)continue;
    const type=uses[overlays.length%uses.length];
    const hw=type==="sport"?7.8:6.7,hd=type==="sport"?4.4:4.7;
    const candidates=[-8,8,0].sort((a,b)=>sample(seed,block.x+a,block.z,2741)-sample(seed,block.x+b,block.z,2741));
    for(const offset of candidates){
      const p={x:block.x+offset,z:block.z-13.1}, entrance={x:p.x,z:north+6.05};
      if(!boxClear(p,hw+.7,hd+.8,1.3)||oldRoad(p.x,p.z)<1.9||
        !boxClear(entrance,.8,1,.65)||!boxClear({x:p.x,z:(entrance.z+p.z)/2},1.05,1,.7))continue;
      const yard={...p,use:type,wid:hw,dep:hd,pathTo:entrance.z,name:names[type]};
      yards[key]=yard;overlays.push(yard);break;
    }
  }
  const route=plan.id==="0,0"?"1":"2";
  const main=plan.streets.filter(s=>s.main&&hypot(s.a,s.b)>30).sort((a,b)=>
    Math.min(hypot(a.a,plan.hub),hypot(a.b,plan.hub))-Math.min(hypot(b.a,plan.hub),hypot(b.b,plan.hub)));
  for(const road of main){
    if(stops.length>=14)break;
    const vertical=road.a.x===road.b.x, axis=vertical?road.a.x:road.a.z,
      lo=Math.min(vertical?road.a.z:road.a.x,vertical?road.b.z:road.b.x),
      hi=Math.max(vertical?road.a.z:road.a.x,vertical?road.b.z:road.b.x),mid=(lo+hi)/2;
    for(const side of [-1,1]){
      const along=mid+side*7.5;
      const p=vertical?{x:axis+side*7.52,z:along}:{x:along,z:axis+side*7.52};
      const wait=vertical?{x:axis+side*5.15,z:along}:{x:along,z:axis+side*5.15};
      const nearest=stops.find(q=>hypot(q,p)<68);
      if(nearest&&(nearest.vertical!==vertical||nearest.side===side||hypot(nearest,p)>25))continue;
      if(!boxClear(p,vertical?1.12:3.28,vertical?3.28:1.12,.8)||shore(wait.x,wait.z)<2||
        plan.streets.some(s=>s!==road&&distance(p,s)<8.6)||overlays.some(q=>sq(q,p)<13))continue;
      const list=transitNames[plan.id]??["Проспект","Площадь","Улица","Парк"];
      const index=Math.floor(stops.length/2), root=nearest?.name??list[index%list.length]+(index>=list.length?" · "+(index+1):"");
      stops.push({...p,wait,vertical,side,route,name:root});
    }
  }
  return {yards,stops};
}

export function amenityGround(yard:NeighborhoodYard,x:number,z:number) {
  const u=Math.abs(x-yard.x),v=Math.abs(z-yard.z);
  if(u<1.12&&z>=yard.pathTo&&z<yard.z+yard.dep)return "parkPath";
  // A real planted part of a lot, not more concrete. Grounds under
  // play/sports props are surfaced in the map geometry instead.
  if(u<=yard.wid&&v<=yard.dep) {
    if(yard.use==="garden")return v<.95?"parkPath":"park";
    return "parkPath";
  }
}
