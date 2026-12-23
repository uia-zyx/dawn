import { sample } from "./scenery";
import type { Point } from "./types";
import type { CityPlan } from "./urbanPlan";

export type CityActivityKind="park"|"bench"|"work"|"market"|"transit"|"street";
export type CityActivity=Point&{id:number;kind:CityActivityKind;angle:number;label:string;home?:Point;start?:Point};
export const cityLifeBudget={metro:{walk:20,traffic:15,activities:18,survivors:10,wrecks:7},
  town:{walk:11,traffic:7,activities:10,survivors:6,wrecks:4}};
export const activityCell=36;
const key=(x:number,z:number)=>Math.floor(x/activityCell)+","+Math.floor(z/activityCell);
export function createActivityIndex(seed:number,plan:CityPlan){
  const cells=new Map<string,CityActivity[]>();
  const add=(p:Point,kind:CityActivityKind,label:string,angle:number,slot=0,home?:Point,start?:Point)=>{
    const id=Math.floor(sample(seed,p.x,p.z,7210+slot+17*["park","bench","work","market","transit","street"].indexOf(kind))*2**31);
    const k=key(p.x,p.z),list=cells.get(k)??[];
    list.push({...p,id,kind,label,angle,home,start});cells.set(k,list);
  };
  for(const p of plan.parks){
    for(const dx of [-5.4,5.4]){
      add({x:p.x+dx,z:p.z+.65},"park",p.name,dx<0?1.57:-1.57,0,undefined,{x:p.x+dx,z:p.z-3.1});
    }
  }
  for(const prop of plan.authored?.props??[]){
    if(prop.type==="bench")add({x:prop.x-.22,z:prop.z},"bench",plan.authored!.name,0);
    if(prop.type==="marketBooth"||prop.type==="glassPavilion"){
      add({x:prop.x-.64,z:prop.z+prop.d*.5+.7},"market",plan.authored!.name,Math.PI,0);
      add({x:prop.x+.72,z:prop.z+prop.d*.5+2.55},"market",plan.authored!.name,Math.PI,1);
    }
    if(prop.type==="transitShelter")add({x:prop.x,z:prop.z+prop.d*.5+1},"transit",plan.authored!.name,Math.PI);
  }
  for(const y of Object.values(plan.yards??{}))
    add({x:y.x+.8,z:y.z+Math.min(y.dep,3.8)},"park",y.name,-1.4,0,undefined,{x:y.x+.8,z:y.pathTo+1});
  for(const stop of plan.stops??[]){
    const angle=stop.vertical?-stop.side*Math.PI*.5:(stop.side>0?Math.PI:0);
    for(const d of [0,1.3,2.7]){
      const x=stop.wait.x+(stop.vertical?0:d);
      const z=stop.wait.z+(stop.vertical?d:0);
      add({x,z},"transit",stop.name,angle,Math.floor(d*10));
    }
  }
  for(const lot of plan.lots){

    const door=lot.access[0]??{x:lot.x,z:lot.z+lot.radius+1};
    const outside={x:door.x+1.25,z:door.z+.85};
    const shelter={x:lot.x+Math.max(1.7,lot.radius*.55),z:lot.z+lot.radius*.46};
    add(outside,"work",lot.landmark==="office"?"Офисный вход":"Жилой двор",Math.PI,0,shelter,{x:door.x+1.25,z:door.z+4.4});
    if(lot.landmark==="office"||sample(seed,lot.x,lot.z,7225)<.31)add({x:door.x-1.6,z:door.z+2.4},"work",lot.landmark==="office"?"Офисный вход":"Жилой двор",.4,3);
  }
  // New storefronts and courtyards are destinations, not empty scenery.
  // Keep the existing per-district active population budget; add only
  // deterministic activity slots, selected by distance during streaming.
  for(const p of plan.infill??[]){
    if(p.kind==="court"){
      for(const side of [-1,1])add({x:p.x+side*p.w*.23,z:p.z-p.front*p.d*.22},"bench","Жилой двор",0,side+1);
    }else if(p.kind==="shop"||p.kind==="civic"||p.kind==="rowhouse"){
      const z=p.z+p.front*(p.d*.5+1.6),start={x:p.x+p.w*.28,z:z+p.front*2.9};
      add({x:p.x+p.w*.22,z},"work",p.kind==="rowhouse"?"Жилой двор":p.kind==="shop"?"Магазин":"Городская служба",
        p.front>0?Math.PI:0,0,undefined,start);
      if(p.kind!=="rowhouse")add({x:p.x-p.w*.23,z:z+p.front*.9},"market","У входа",p.front>0?Math.PI:0,2);
    }
  }
  for(const b of Object.values(plan.blocks)){
    if(b.park||b.yard||b.use==="promenade")continue;
    const side=sample(seed,b.x,b.z,14568)<.5?-1:1;
    add({x:b.x+side*4.3,z:b.z-3.1},"park","Двор квартала",side*Math.PI/2,3,
      undefined,{x:b.x+side*7.9,z:b.z+4.0});
  }
  // Ordinary street corners still have people even between named venues.
  for(const street of plan.streets){
    const dx=street.b.x-street.a.x,dz=street.b.z-street.a.z,length=Math.hypot(dx,dz);
    if(length<21||!street.main&&sample(seed,street.a.x,street.b.z,7228)>.64)continue;
    for(const side of [-1,1]){
      const t=side<0?.21:.73;
      const p={x:street.a.x+dx*t+dz/length*side*6.02,
        z:street.a.z+dz*t-dx/length*side*6.02};
      add(p,"street","Угол квартала",Math.atan2(dx*side,dz*side));
    }
  }
  return cells;
}
export function localCityActivities(cells:ReadonlyMap<string,readonly CityActivity[]>,p:Point,r:number){
  const out:CityActivity[]=[];
  for(let x=Math.floor((p.x-r)/activityCell);x<=Math.floor((p.x+r)/activityCell);x++)
    for(let z=Math.floor((p.z-r)/activityCell);z<=Math.floor((p.z+r)/activityCell);z++)
      for(const a of cells.get(x+","+z)??[])
        if((a.x-p.x)**2+(a.z-p.z)**2<=r*r)out.push(a);
  return out;
}
