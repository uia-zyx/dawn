import type { Point } from "../engine/types";

export type GuideProfile = { look: number; reconnect: number; ribbon: number };
// Re-evaluated after moving office desk markers clear of furniture.
export const cityGuide: GuideProfile = { look: 11.5, reconnect: 12, ribbon: 29 };
const distance = (a:Point,b:Point) => Math.hypot(a.x-b.x,a.z-b.z);
const mix = (a:Point,b:Point,t:number) => ({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t});

/** Follow the road ahead, not the straight line through the nearest building. */
export function localGuide(path: readonly Point[], from:Point, p:GuideProfile=cityGuide) {
  if(path.length<2)return { line: [] as Point[], cue:path[0], offset:Infinity };
  let segment=1, anchor=path[0], best=Infinity;
  for(let i=1;i<path.length;i++){
    const a=path[i-1], b=path[i], dx=b.x-a.x,dz=b.z-a.z,len2=dx*dx+dz*dz;
    if(len2<.0000001)continue;
    const t=Math.max(0,Math.min(1,((from.x-a.x)*dx+(from.z-a.z)*dz)/len2));
    const x=a.x+dx*t,z=a.z+dz*t,d2=(x-from.x)**2+(z-from.z)**2;
    // At crossings, prefer the earliest route visit rather than jumping ahead.
    if(d2+1e-8<best){best=d2;segment=i;anchor={x,z};}
  }
  const offset=Math.sqrt(best), line=[anchor];
  let cue:Point|undefined=offset>p.reconnect?anchor:undefined;
  let left=p.ribbon, look=Math.min(p.look,p.ribbon);
  for(let i=segment;i<path.length;i++){
    const a=i===segment?anchor:path[i-1], b=path[i], d=distance(a,b);
    if(d<1e-6)continue;
    if(!cue&&look<=d)cue=mix(a,b,look/d);
    look-=d;
    if(left<=d){
      line.push(mix(a,b,left/d));
      break;
    }
    left-=d;
    line.push(b);
  }
  return {line,cue:cue??path.at(-1),offset};
}
