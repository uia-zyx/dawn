import type { Point } from "../engine/types";
export function routeRemainingDistance(trail:readonly Point[],p:Point) {
 if(!trail.length)return 0;
 if(trail.length===1)return Math.hypot(trail[0].x-p.x,trail[0].z-p.z);
 let closest=Infinity,best=0,walked=0,total=0;
 for(let i=1;i<trail.length;i++){
  const a=trail[i-1],b=trail[i],x=b.x-a.x,z=b.z-a.z,len=Math.hypot(x,z);
  if(!len)continue;
  const f=Math.min(1,Math.max(0,((p.x-a.x)*x+(p.z-a.z)*z)/(len*len)));
  const d=Math.hypot(a.x+x*f-p.x,a.z+z*f-p.z);
  if(d<closest){closest=d;best=walked+len*f;}
  walked+=len;total+=len;
 }
 return Number.isFinite(closest)?Math.max(0,total-best)+closest:0;
}
