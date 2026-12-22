import { sample } from "./scenery";
import type { Point } from "./types";
import type { CityPlan, CityStreet } from "./urbanPlan";
import { intersect, type Rect, type StreetPatch } from "./streetSurfaces";

type Fracture = { kind:"crack"; a:Point;b:Point; width:number; shade:number; bounds:Rect };
type Washout = { kind:"hole"; at:Point; rx:number; rz:number; angle:number; border:number[]; severe:boolean; shoulder?:boolean; salt:number; bounds:Rect };
type Scar = Fracture|Washout;
type RoadPlan = Map<string,Scar[]>;
type Shore=(x:number,z:number)=>number;
export type RoadLayer = { vertices:Point[]; color:number; height:number; cover:number; scrub?:Point };
const memo=new WeakMap<CityPlan,{seed:number;plan:RoadPlan}>();
const bin=(x:number,z:number)=>Math.floor(x/32)+","+Math.floor(z/32);
const roadSeed=(seed:number,p:CityStreet)=>Math.floor(sample(seed,p.a.x+p.b.x*.71,p.a.z+p.b.z*.59,10111)*0x100000000);

function createPlan(seed:number,district:CityPlan,shore:Shore):RoadPlan {
  const index:RoadPlan=new Map(),add=(s:Scar)=>{
    const b=s.bounds;
    for(let i=Math.floor(b.x0/32);i<=Math.floor(b.x1/32);i++)for(let j=Math.floor(b.z0/32);j<=Math.floor(b.z1/32);j++){
      const tag=i+","+j,list=index.get(tag);
      if(list)list.push(s);else index.set(tag,[s]);
    }
  };
  for(const s of district.streets){
    const len=Math.hypot(s.b.x-s.a.x,s.b.z-s.a.z);
    if(len<10)continue;
    const dx=(s.b.x-s.a.x)/len,dz=(s.b.z-s.a.z)/len,rngKey=roadSeed(seed^district.identity.salt,s);
    const rand=(i:number)=>sample(rngKey,i,0,10112);
    const point=(along:number,side:number)=>({x:s.a.x+dx*along-dz*side,z:s.a.z+dz*along+dx*side});
    const dry=(p:Point,r:number)=>shore(p.x,p.z)>4.4+r&&
      (r<.7||[-r,r].every(x=>[-r,r].every(z=>shore(p.x+x,p.z+z)>3.2)));
    const region=rand(1),clusters=region<.16?0:region<.48?1:region<.79?2:3;
    for(let n=0;n<clusters;n++){
      const k=n*43+11;
      const along=8+(len-16)*(.12+(.78/clusters)*(n+rand(k)));
      const side=(rand(k+1)<.47?-1:1)*(rand(k+2)*2.8);
      const at=point(along,side);
      const radius=.56+rand(k+3)*1.30, severe=rand(k+4)>.62;
      const rx=radius*(severe?1.40:1), rz=.48+rand(k+5)*.81, r=Math.max(rx,rz);
      const angle=Math.atan2(dz,dx)+(rand(k+6)-.5)*.94;
      // The visible rim and the physical affected ellipse both use this seed.
      if(dry(at,r+1.5)&&len>17&&Math.abs(side)<3.05)
        add({kind:"hole",at,rx,rz,angle,severe,salt:rngKey^k,border:Array.from({length:11},(_,i)=>.71+rand(k+i+14)*.42),
          bounds:{x0:at.x-r*1.25,z0:at.z-r*1.25,x1:at.x+r*1.25,z1:at.z+r*1.25}});
      const run=3.0+rand(k+7)*4.5;
      const across=(rand(k+8)<.55?-1:1);
      const roadCrack=(a:Point,b:Point,width:number,shade:number)=>{
        if(!dry(a,.16)||!dry(b,.16))return;
        add({kind:"crack",a,b,width,shade,bounds:{
          x0:Math.min(a.x,b.x)-.24,z0:Math.min(a.z,b.z)-.24,
          x1:Math.max(a.x,b.x)+.24,z1:Math.max(a.z,b.z)+.24,
        }});
      };
      let last=point(along-run*.49,side+across*.42);
      for(let j=0;j<5;j++){
        const a=along-run*.49+(j+1)*run*.2;
        const to=point(a,side+across*((j%3)*.51+rand(k+25+j)*.31)-.6);
        roadCrack(last,to,.052+rand(k+31+j)*.067,rand(k+33+j));
        if(j===1||j===3){
          const branch=point(a+.55+rand(k+33+j)*1.3,side-across*(.75+rand(k+34+j)*1.42));
          roadCrack(to,branch,.044+rand(k+36+j)*.035,.74);
          if(j===3)roadCrack(branch,point(a+2.7,side-across*2.7),.048,.76);
        }
        last=to;
      }
    }
    // Occasional long edge shear strips: the shoulder pavement slumps
    // into the gutter while at least one full lane remains passable.
    if(len>24&&rand(70)>.59){
      const offset=len*(.26+rand(71)*.49),side=rand(72)>.51?-1:1;
      const at=point(offset,side*(3.28+rand(73)*.21));
      const rx=2.6+rand(74)*1.32,rz=.98+rand(75)*.69;
      if(shore(at.x,at.z)>5.2&&[-rx,0,rx].every(m=>[-1.85,1.3].every(n=>
        shore(at.x+dx*m-dz*n,at.z+dz*m+dx*n)>3.5))){
        const ux=Math.abs(dx)*rx*1.35+Math.abs(dz)*rz*1.35,uz=Math.abs(dz)*rx*1.35+Math.abs(dx)*rz*1.35;
        add({kind:"hole",at,rx,rz,angle:Math.atan2(dz,dx)+(rand(76)-.5)*.24,severe:true,
          shoulder:true,salt:rngKey^0x43582,border:Array.from({length:11},(_,i)=>.57+rand(80+i)*.73),
          bounds:{x0:at.x-ux,z0:at.z-uz,x1:at.x+ux,z1:at.z+uz}});
      }
    }
    // A lateral settlement crack at some edge transitions instead of a
    // regular array of identical x/z fractures.
    if(len>17&&rand(2)>.72){
      const offset=len*(.26+rand(3)*.49),sign=rand(4)<.5?-1:1;
      const a=point(offset,sign*3.25),b=point(offset+1.36,sign*.91);
      if(dry(a,.1)&&dry(b,.1))
        add({kind:"crack",a,b,width:.10,shade:.71,bounds:{x0:Math.min(a.x,b.x)-.25,z0:Math.min(a.z,b.z)-.25,x1:Math.max(a.x,b.x)+.25,z1:Math.max(a.z,b.z)+.25}});
    }
  }
  return index;
}
function roadPlan(seed:number,district:CityPlan,shore:Shore) {
  let m=memo.get(district);
  if(!m||m.seed!==seed){m={seed,plan:createPlan(seed,district,shore)};memo.set(district,m);}
  return m.plan;
}

export function clipRoadPolygon(poly:Point[],rect:Rect){
  for(const [axis,mul,edge] of [["x",1,rect.x0],["x",-1,rect.x1],["z",1,rect.z0],["z",-1,rect.z1]] as const){
    const out:Point[]=[];
    for(let i=0;i<poly.length;i++){
      const a=poly[i],b=poly[(i+1)%poly.length],ax=(a[axis]-edge)*mul,bx=(b[axis]-edge)*mul;
      if(ax>=-1e-8)out.push(a);
      if((ax>0&&bx<0)||(ax<0&&bx>0)){
        const t=ax/(ax-bx);
        out.push({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t});
      }
    }
    poly=out;if(poly.length<3)return [];
  }
  return poly;
}
const quad=(a:Point,b:Point,width:number):Point[]=>{
  const n=Math.hypot(a.x-b.x,a.z-b.z),mx=(a.z-b.z)*width*.5/n,mz=(b.x-a.x)*width*.5/n;
  return [{x:a.x+mx,z:a.z+mz},{x:b.x+mx,z:b.z+mz},{x:b.x-mx,z:b.z-mz},{x:a.x-mx,z:a.z-mz}];
};
function ring(h:Washout,factor:number) {
  const co=Math.cos(h.angle),si=Math.sin(h.angle);
  return h.border.map((scale,i)=>{
    const q=i*Math.PI*2/h.border.length,dx=Math.cos(q)*h.rx*scale*factor,dz=Math.sin(q)*h.rz*scale*factor;
    return {x:h.at.x+dx*co-dz*si,z:h.at.z+dx*si+dz*co};
  });
}
export function drawRoadDamage(seed:number,d:CityPlan,bounds:Rect,patches:readonly StreetPatch[],shore:Shore):RoadLayer[] {
  const shapes=roadPlan(seed,d,shore).get(bin(bounds.x0,bounds.z0))??[];
  const output:RoadLayer[]=[];
  const surface=patches.filter(p=>p.kind==="asphalt");
  const add=(poly:Point[],clips:Rect[],color:number,height:number,cover:number)=>{
    for(const rect of clips){
      const vertices=clipRoadPolygon(poly,rect);
      if(vertices.length>=3)output.push({vertices,color,height,cover});
    }
  };
  for(const s of shapes){
    let target:Rect[]=surface.filter(r=>intersect(r,s.bounds)&&intersect(r,bounds)).map(r=>intersect(r,bounds)!);
    for(const p of patches)if(p.kind==="deck"&&intersect(p,s.bounds))target=target.flatMap(r=>withoutRoadRect(r,p));
    if(!target.length)continue;
    if(s.kind==="crack"){
      add(quad(s.a,s.b,s.width+.06),target,0x64635a,.013,.18);
      add(quad(s.a,s.b,s.width),target,s.shade>.38?0x262925:0x33342b,.019,.16);
      continue;
    }
    const outside=ring(s,1.1),mid=ring(s,.89),inside=ring(s,.64);
    // Per-edge curb fragments and a deeper exposed bed. No circular decals
    // or recurring atlas tile; geometry can cross chunk boundaries intact.
    add(outside,target,s.severe?0x312f2b:0x383a34,.023,.24);
    for(let i=0;i<mid.length;i++){
      const j=(i+1)%mid.length;
      const q=sample(s.salt,i,1,10117);
      add([outside[i],outside[j],mid[j],mid[i]],target,q>.49?0x55544b:0x46443d,.026,.29);
      add([mid[i],mid[j],inside[j],inside[i]],target,q>.71?0x776b59:q>.38?0x635b4c:0x505045,.031,.31);
    }
    add(inside,target,s.shoulder?0x776b56:s.severe?0x625747:0x6a6150,.027,.31);
    if(s.shoulder){
      const ca=Math.cos(s.angle),sa=Math.sin(s.angle);
      // Broken edge contains matte soil, detached asphalt fins, and just
      // a few small surviving tufts where tires rarely touch.
      for(let i=0;i<6;i++){
        const f=sample(s.salt,i,9,10131),g=sample(s.salt,i,3,10132);
        const u=(f-.5)*s.rx*1.48,v=(g-.5)*s.rz*.95;
        const x=s.at.x+u*ca-v*sa,z=s.at.z+u*sa+v*ca;
        const a={x:x-.23-f*.31,z:z+.07},b={x:x+.18+g*.34,z:z-.09-f*.22};
        add(quad(a,b,.14+g*.28),target,g>.43?0x4c4940:0x8e7c61,.034,.27);
        if(i%2===0&&target.some(t=>x>=t.x0+.09&&x<=t.x1-.09&&z>=t.z0+.09&&z<=t.z1-.09))
          output.push({vertices:[],color:0,height:.035,cover:0,scrub:{x,z}});
      }
    }
    for(let i=0;i<5;i++){
      const t=sample(s.salt,i,2,10115),a=i*2.39796;
      const p={x:s.at.x+Math.cos(a)*s.rx*.54*t,z:s.at.z+Math.sin(a)*s.rz*.48*t};
      const h=.065+t*.102;
      add([{x:p.x-h,z:p.z+.015},{x:p.x,z:p.z-h},{x:p.x+h,z:p.z+h*.39},{x:p.x+.027,z:p.z+h}],target,
        t>.48?0x918472:0x4c4940,.036,.34);
    }
  }
  return output;
}
export function withoutRoadRect(a:Rect,b:Rect):Rect[]{
  const q=intersect(a,b);
  if(!q)return [a];
  return [
    { ...a,x1:q.x0 },{ ...a,x0:q.x1 },{ x0:q.x0,x1:q.x1,z0:a.z0,z1:q.z0 },
    { x0:q.x0,x1:q.x1,z0:q.z1,z1:a.z1 },
  ].filter(r=>r.x1-r.x0>1e-5&&r.z1-r.z0>1e-5);
}

export function chopRoadMark(p:StreetPatch,seed:number):StreetPatch[]{
  if(p.kind!=="line"&&p.kind!=="zebra"&&p.kind!=="joint")return [p];
  const vertical=p.z1-p.z0>p.x1-p.x0,lo=vertical?p.z0:p.x0,hi=vertical?p.z1:p.x1;
  const fixed=vertical?(p.x0+p.x1)*.5:(p.z0+p.z1)*.5,res:StreetPatch[]=[];
  for(let i=Math.floor(lo/.52);i*.52<hi;i++){
    const t=sample(seed,i,Math.floor(fixed*3.1),p.kind==="line"?10121:10122);
    if(t<(p.kind==="line"?.29:.12))continue;
    const a=Math.max(i*.52,lo),b=Math.min((i+1)*.52-(t<.67?.07:0),hi);
    if(b-a<.025)continue;
    res.push(vertical?{...p,z0:a,z1:b}:{...p,x0:a,x1:b});
  }
  return res;
}
export function potholeBounds(seed:number,d:CityPlan,bounds:Rect,shore:Shore) {
  return (roadPlan(seed,d,shore).get(bin(bounds.x0,bounds.z0))??[])
    .filter(p=>p.kind==="hole").map(p=>p.bounds);
}
export function potholeSeverity(seed:number,d:CityPlan,x:number,z:number,shore:Shore){
  if(shore(x,z)<=3.2)return 0;
  let amount=0;
  for(const p of roadPlan(seed,d,shore).get(bin(x,z))??[]){
    if(p.kind!=="hole"||x<p.bounds.x0||z<p.bounds.z0||x>p.bounds.x1||z>p.bounds.z1)continue;
    const co=Math.cos(p.angle),si=Math.sin(p.angle),u=x-p.at.x,v=z-p.at.z;
    const a=(u*co+v*si)/p.rx,b=(v*co-u*si)/p.rz;
    const deg=(Math.atan2(b,a)+Math.PI*2)%(Math.PI*2)*p.border.length/(Math.PI*2);
    const i=Math.floor(deg),rim=p.border[i]*(1-deg+i)+p.border[(i+1)%p.border.length]*(deg-i);
    const radial=Math.hypot(a,b)/rim;
    if(radial<1)amount=Math.max(amount,(p.severe?.88:.51)*Math.min(1,(1-radial)*3.3));
  }
  return amount;
}
