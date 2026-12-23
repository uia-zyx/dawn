import { curve, sectorSize } from "../config/expedition";
import { sample } from "./scenery";
import type { Point } from "./types";

export const infrastructureTypes = {
  house: { label: "Заброшенный дом", color: "#e1bd96", kind: 14, radius: 6, gap: 14, frequency: 1 },
  airfield: { label: "Заброшенный аэродром", color: "#abdef4", kind: 0, radius: 10, gap: 39, frequency: .37 },
  radio: { label: "Радиорелейная станция", color: "#fac476", kind: 14, radius: 6, gap: 19, frequency: .61 },
  cell: { label: "Сотовая вышка", color: "#ddb6f5", kind: 14, radius: 4, gap: 15, frequency: .68 },
  depot: { label: "Сельский склад", color: "#d2d79c", kind: 14, radius: 8, gap: 15, frequency: .82 },
  water: { label: "Водонапорная станция", color: "#91d1cf", kind: 14, radius: 6, gap: 15, frequency: .49 },
} as const;

export type InfrastructureKind = keyof typeof infrastructureTypes;
export type Place = Point & { radius: number; infrastructure: InfrastructureKind };
export type Pole = Point;
export type Span = { a: Pole; b: Pole };
export type Cable = { a: Point & { y: number }; b: Point & { y: number } };
type Occupied = Point & { radius: number; floors?:number };

const distance = (a:Point,b:Point) => Math.hypot(a.x-b.x,a.z-b.z);
const sameAxis = (a:Point,b:Point) => Math.max(Math.abs(a.x-b.x),Math.abs(a.z-b.z));
/** Actual auxiliary footprints beside a settlement. The runways and
 * antennas are rendered beyond the nominal house radius. */
export function infrastructureClearance(p:Place,q:Point,margin=0){
  if(sameAxis(p,q)<p.radius+margin)return false;
  const {x,z}=p;
  switch(p.infrastructure){
    case "airfield":return !(q.x>x+8-margin&&q.x<x+23+margin&&Math.abs(q.z-z)<38+margin);
    case "radio":case "cell":return !((Math.abs(q.x-x-p.radius-2.25)<.73+margin)&&(Math.abs(q.z-z+2.5)<.73+margin));
    case "water":return !(Math.abs(q.x-x-p.radius-2.4)<.93+margin&&Math.abs(q.z-z+1.6)<.85+margin);
    case "depot":return !(Math.abs(q.x-x+p.radius+3.1)<2.3+margin&&Math.abs(q.z-z+1)<2.63+margin);
    default:return true;
  }
}
const grid = (p:Point) => ({x:Math.floor(p.x)+.5,z:Math.floor(p.z)+.5});

export function planInfrastructure(
  seed:number, a:number, b:number, hub:Point, ends:readonly Point[],
  occupied:readonly Occupied[], shore:(x:number,z:number)=>number,
  nearRoad:(x:number,z:number,width:number)=>boolean,
  localRoad:(x:number,z:number,width:number)=>boolean=nearRoad,
) {
  const dry = (p:Point, radius:number, min:number) => {
    for(const dx of [-radius,0,radius])for(const dz of [-radius,0,radius])
      if(shore(p.x+dx,p.z+dz)<min)return false;
    return true;
  };
  const places:Place[] = [], poles:Pole[] = [], spans:Span[] = [];
  const kinds:InfrastructureKind[] = ["airfield","house","house","radio","cell","depot","water"];
  // Near-rural POIs use a separate stream from legacy settlements and story.
  for(const [i, infrastructure] of kinds.entries()){
    const def = infrastructureTypes[infrastructure];
    if(sample(seed,a,b,9110+i)>def.frequency)continue;
    for(let n=0;n<68;n++){
      const channel = 9200+i*233+n*3;
      const arm = Math.floor(sample(seed,a,b,channel)*ends.length);
      const end = ends[arm];
      const p = curve(hub,end,.18+.28*sample(seed,a,b,channel+1));
      const d = distance(hub,end) || 1;
      const side = n%2 ? 1 : -1;
      const offset = (def.gap+18+92*sample(seed,a,b,channel+2))*side;
      const position = grid({x:p.x+(end.z-hub.z)/d*offset,z:p.z-(end.x-hub.x)/d*offset});
      if(Math.abs(position.x-a*sectorSize)>sectorSize*.5-def.gap-14 ||
         Math.abs(position.z-b*sectorSize)>sectorSize*.5-def.gap-14 ||
         nearRoad(position.x,position.z,def.gap+8) ||
         localRoad(position.x,position.z,def.gap+5) ||
         !dry(position,infrastructure==="airfield"?32:Math.ceil(def.radius+2),1.6) ||
         occupied.some(q=>sameAxis(q,position)<q.radius+def.gap+8) ||
         places.some(q=>sameAxis(q,position)<def.gap+infrastructureTypes[q.infrastructure].gap+9))continue;
      if(infrastructure==="airfield"){
        let clear=true;
        for(let z=-36;z<=36;z+=4)for(const x of [10,14,18])
          if(shore(position.x+x,position.z+z)<1.6)clear=false;
        if(!clear)continue;
      }
      places.push({...position,infrastructure,radius:def.radius});break;
    }
  }

  // Each pair of adjacent hubs owns exactly one line. Footings go only on
  // dry ground. A line may cross a narrow river between two sound poles.
  const poleKeys=new Set<string>();
  for(const end of ends.slice(0,2)){
    const d = distance(hub,end), count=Math.ceil(d/44);
    const dx = (end.z-hub.z)/d, dz = -(end.x-hub.x)/d;
    let last: Pole|undefined;
    for(let i=0;i<=count;i++){
      const p = curve(hub,end,i/count);
      const off = i===0||i===count ? {x:7,z:7} : {x:dx*7,z:dz*7};
      let next=grid({x:p.x+off.x,z:p.z+off.z});
      const footing=(q:Pole)=>dry(q,1,1.3)&&
        !occupied.some(site=>sameAxis(site,q)<site.radius+1.4)&&
        places.every(site=>infrastructureClearance(site,q,1.4))&&!localRoad(q.x,q.z,4.35);
      if(!footing(next)&&i>0&&i<count)
        next=grid({x:p.x-off.x,z:p.z-off.z});
      if(!footing(next))continue;
      if(last&&distance(last,next)<=98){
        const from=last;
        const dx=next.x-from.x,dz=next.z-from.z;
        const blocked=occupied.some(site=>{
          if((site.floors??1)<3)return false;
          const t=Math.max(0,Math.min(1,((site.x-from.x)*dx+(site.z-from.z)*dz)/(dx*dx+dz*dz)));
          return sameAxis(site,{x:from.x+t*dx,z:from.z+t*dz})<site.radius+1.35;
        });
        if(!blocked)spans.push({a:last,b:next});
      }
      const key=next.x+","+next.z;
      if(!poleKeys.has(key)){poleKeys.add(key);poles.push(next);}
      last=next;
    }
  }
  return {places,poles,spans};
}

export const poleWidth = .40;
export const poleHeight = 8.7;
export const crossarmHeight = 8.12;
export const lineInsulators = [-.78,0,.78] as const;
export function spanCables(span: Span) {
  const length=distance(span.a,span.b), step=Math.ceil(length/4.2);
  const cables:Cable[]=[];
  for(const off of lineInsulators) {
    const point=(t:number)=>({
      x:span.a.x+(span.b.x-span.a.x)*t+off,
      y:crossarmHeight+.13 - 4*t*(1-t)*Math.min(1.7,.67+length*.013),
      z:span.a.z+(span.b.z-span.a.z)*t,
    });
    for(let i=0;i<step;i++) cables.push({a:point(i/step),b:point((i+1)/step)});
  }
  return cables;
}
