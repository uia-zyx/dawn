import type { Point } from "./types";
import type { CityPlan, CityStreet } from "./urbanPlan";
import { sample } from "./scenery";

export type InfillKind = "rowhouse"|"shop"|"workshop"|"garage"|"civic"|"court"|"parking"|"service";
export type Infill = Point & { id:string;block:string;kind:InfillKind;w:number;d:number;height:number;front:-1|1;color:number;roof:number; roll:number };
export type InfillWall=Point&{w:number;d:number;type:"wall"|"window"|"door";height:number};
type Plot=Point&{radius:number};
type Box=Point&{w:number;d:number};
const shells=new Set<InfillKind>(["rowhouse","shop","workshop","garage","civic"]);
export const isInfillBuilding=(kind:InfillKind)=>shells.has(kind);
const schemes={
  rowhouse:{walls:[0xb27f62,0x9a7268,0xaaa18a,0x8c9697],roofs:[0x575955,0x7d5747,0x5d6968],w:[10,13],d:[6.5,8],h:[4.8,7.6]},
  shop:{walls:[0xb29b78,0x74928b,0xb48164,0xa9a28d],roofs:[0x625e55,0x596868,0x72594d],w:[10,14],d:[7,9],h:[3.35,5.25]},
  workshop:{walls:[0x787970,0x8d7465,0x877b60,0x766e66],roofs:[0x5c6363,0x65594f,0x655d55],w:[10,14],d:[7,9],h:[4.3,5.65]},
  garage:{walls:[0x9c917b,0x737d77,0x8b7b68,0x7f6a58],roofs:[0x5a605b,0x625850,0x68544d],w:[7,11.5],d:[5,6.65],h:[2.85,3.8]},
  civic:{walls:[0xb5a889,0xa8a99a,0x939d8c,0xa88669],roofs:[0x655d53,0x5d6665,0x6a594e],w:[10,14],d:[7,9],h:[3.8,6.2]},
} as const;
const span=(t:number,p:readonly [number,number])=>p[0]+(p[1]-p[0])*t;
const aligned=(r:number)=>Math.round(r*4)/4;
const grid=(x:number,z:number)=>Math.floor(x/32)+","+Math.floor(z/32);
const overlaps=(a:Box,b:Box,margin=0)=>Math.abs(a.x-b.x)<(a.w+b.w)*.5+margin&&Math.abs(a.z-b.z)<(a.d+b.d)*.5+margin;
function padded(a:Box, d:number){return {x:a.x,z:a.z,w:a.w+d*2,d:a.d+d*2};}
function rect(a:Point,b:Point,w:number):Box {
  return {x:(a.x+b.x)*.5,z:(a.z+b.z)*.5,w:Math.abs(a.x-b.x)+w*2,d:Math.abs(a.z-b.z)+w*2};
}
function binsOf(b:Box){
  const found:string[]=[];
  for(let i=Math.floor((b.x-b.w*.5)/32);i<=Math.floor((b.x+b.w*.5)/32);i++)
    for(let j=Math.floor((b.z-b.d*.5)/32);j<=Math.floor((b.z+b.d*.5)/32);j++)found.push(i+","+j);
  return found;
}
const insert=<T>(cells:Map<string,T[]>,key:string,a:T)=>{
  const items=cells.get(key);
  if(items)items.push(a);else cells.set(key,[a]);
};
const margin=(p:Plot, extra:number):Box=>({x:p.x,z:p.z,w:(p.radius+extra)*2,d:(p.radius+extra)*2});

export function planInfill(seed:number,city:CityPlan,legacy:readonly (Plot&{access?:Point[];kind?:number})[],
  shore:(x:number,z:number)=>number,oldRoad:(x:number,z:number)=>number) {
  const pools=new Map<string,Box[]>(),buildings:Infill[]=[],publicLots:Infill[]=[];
  const prohibit=(b:Box)=>{for(const cell of binsOf(b))insert(pools,cell,b);};
  for(const s of legacy)prohibit(margin(s,s.kind===0?15:2.9));
  for(const s of city.lots)prohibit(margin(s,2.7));
  for(const s of city.parks)prohibit(margin(s,2.3));
  for(const s of Object.values(city.yards??{}))prohibit({x:s.x,z:s.z,w:s.wid*2+4.4,d:s.dep*2+4.4});
  for(const s of city.stops??[])prohibit({x:s.x,z:s.z,w:s.vertical?5.8:9.2,d:s.vertical?9.2:5.8});
  if(city.signature)prohibit({x:city.signature.x,z:city.signature.z,w:13,d:13});
  // Preserve all standing travel, face clearances and building/office door
  // connections already stored in the save. Street width already includes
  // flanking sidewalks; the +.8m setback also gives the windows breathing room.
  for(const s of city.streets)prohibit(rect(s.a,s.b,6.65));
  const links=new Set<string>();
  for(const s of [...legacy,...city.lots])if(s.access)for(let i=1;i<s.access.length;i++){
    const a=s.access[i-1],b=s.access[i],key=a.x+","+a.z+">"+b.x+","+b.z;
    if(links.has(key))continue;
    links.add(key);
    // Orthogonal access and the short authored diagonals reserve clearance.
    const n=Math.max(1,Math.ceil(Math.hypot(a.x-b.x,a.z-b.z)/5));
    for(let j=1;j<=n;j++){
      const cut=(i:number)=>({x:a.x+(b.x-a.x)*i/n,z:a.z+(b.z-a.z)*i/n});
      prohibit(rect(cut(j-1),cut(j),1.85));
    }
  }
  const open=(b:Box)=>binsOf(b).every(c=>!pools.get(c)?.some(p=>overlaps(b,p)));
  const usable=(b:Box)=>open(b)&&[-b.w*.49,0,b.w*.49].every(dx=>[-b.d*.49,0,b.d*.49].every(dz=>
    shore(b.x+dx,b.z+dz)>2.1&&oldRoad(b.x+dx,b.z+dz)>3.4));
  const blocks=Object.entries(city.blocks).sort(([,a],[,b])=>Math.hypot(a.x-city.hub.x,a.z-city.hub.z)-Math.hypot(b.x-city.hub.x,b.z-city.hub.z));
  const metro=city.kind==="metro",limit=metro?104:24;
  const newShell=(options:{p:Box;kind:InfillKind;front:-1|1;roll:number;id:string;block:string;color:number})=>{
    const {p,kind,front,roll,id,block,color}=options,style=schemes[kind as keyof typeof schemes];
    const height=aligned(span(roll,style.h));
    return {...p,id,block,kind,front,height,color,roof:style.roofs[Math.floor(roll*style.roofs.length)],roll};
  };
  const nearestRoad=(p:Point,front:number):CityStreet|undefined=>{
    const z=p.z+front*city.step*.5;
    return city.streets.find(s=>s.a.z===z&&s.b.z===z&&p.x>=Math.min(s.a.x,s.b.x)&&p.x<=Math.max(s.a.x,s.b.x));
  };
  const id=city.identity.salt;
  for(const [block,b] of blocks){
    if(b.park||b.use==="promenade")continue;
    const r=(i:number)=>sample(seed^id,b.x,b.z,i);
    const zone=b.zone??"residential";
    const orient:-1|1=r(11301)<.49?-1:1;
    const kind=(j:number):InfillKind=>zone==="industrial"?(j===0?"workshop":"garage"):
      zone==="commerce"?(j===0?"shop":r(11302)>.27?"shop":"garage"):
      zone==="civic"?(j===0?"civic":r(11303)>.46?"shop":"garage"):
      j===0?(r(11304)>.69?"garage":"rowhouse"):"garage";
    const offsets=r(11304)>.5?[-11,10,0]:[11,-10,0];
    const max=b.use==="plaza"?1:metro?2:1;
    let placed=0;
    for(const row of [orient,orient===1?-1:1] as const){
      const road=nearestRoad(b,row);
      // A building must have a recognizable frontage and a short foot lane.
      if(!road)continue;
      for(const lateral of offsets){
        if(placed>=max||buildings.length>=limit)break;
        const k=kind(placed),style=schemes[k as keyof typeof schemes],roll=r(11310+placed*7+(row===1?1:0));
        const w=aligned(span(roll,style.w)),d=aligned(span(1-roll,style.d));
        const x=aligned(b.x+lateral+(roll-.5)*1.8), z=aligned(b.z+row*(13.9+roll*1.6));
        const mass={x,z,w,d};
        const frontZ=z+row*d*.5,walk={x,z:(frontZ+road.a.z-row*6.82)*.5,w:1.75,d:Math.abs(frontZ-road.a.z+row*6.82)};
        if(!usable(mass)||!open(walk)||shore(walk.x,walk.z)<1.9)continue;
        buildings.push(newShell({p:mass,id:block+"#b"+placed,block,kind:k,front:row,
          color:style.walls[Math.floor(r(11304+placed)*style.walls.length)],roll}));
        prohibit(padded(mass,2.05));
        prohibit(padded(walk,.65));
        placed++;
        // Usually one wing points into the block, not all houses on a single line.
        if(placed>=1)break;
      }
    }
    if(!placed&&buildings.length<limit){
      // Interior mews: empty side parcels still deserve inhabited blocks
      // when the original street graph leaves no legal straight frontage.
      // A three-metre landing connects into the open shared courtyard.
      const k:InfillKind=zone==="industrial"?"workshop":zone==="commerce"?"shop":
        zone==="civic"?r(11337)<.66?"civic":"shop":r(11337)<.78?"rowhouse":"garage";
      const style=schemes[k as keyof typeof schemes],roll=r(11338);
      const points:Array<[number,number]>=[[offsets[0],13],[offsets[1],13],[0,13],
        [offsets[1],-13],[offsets[0],-13],[0,-13],[offsets[0],6],[offsets[1],-6],[0,5],[0,-6]];
      for(const [nx,nz] of points){
        if(b.use==="plaza"&&Math.hypot(nx,nz)<11)continue;
        const turn:-1|1=nz>0?-1:1,w=aligned(7.7+roll*2.7),d=aligned(5.3+roll*1.8);
        const p={x:aligned(b.x+nx),z:aligned(b.z+nz),w,d};
        const landing={x:p.x,z:p.z+turn*(d*.5+1.6),w:2.1,d:3.20};
        if(!usable(p)||!open(landing)||shore(landing.x,landing.z)<1.9)continue;
        buildings.push(newShell({p,id:block+"#m",block,kind:k,front:turn,
          color:style.walls[Math.floor(r(11339)*style.walls.length)],roll}));
        prohibit(padded(p,2.0));
        prohibit(padded(landing,.7));
        placed++;
        break;
      }
    }
    const species:InfillKind[]=zone==="commerce"||zone==="industrial"?["parking","service","court"]:
      zone==="civic"?["court","parking","service"]:["court","parking","service"];
    if(publicLots.length>=limit*1.43)continue;
    // Keep an open middle passage; greenery and parking share the leftover
    // corners, rather than plopping a large obstacle in the block center.
    for(let j=0;j<species.length;j++){
      const k=species[j],front=(j%2?orient:-orient) as -1|1;
      const at=(l:number)=>({x:aligned(b.x+l),z:aligned(b.z+front*(j===2?10:14.1)),
        w:k==="parking"?8.1:k==="court"?9.2:4.7,d:k==="parking"?6.1:k==="court"?6.7:4});
      const candidates=r(11324+j)<.5?[-14,14,0]:[14,-14,0];
      const b0=candidates.map(at).find(usable);
      if(!b0)continue;
      publicLots.push({...b0,id:block+"#d"+j,block,kind:k,front,height:0,color:k==="court"?0x72824b:0x807d70,
        roof:0x52534e,roll:r(11332+j)});
      prohibit(padded(b0,1.15));
      if(!metro||placed>0||publicLots.length>=limit*1.43)break;
    }
  }
  // Second, strictly additive pass: preserve every shell and lot generated
  // by older saves. Place small street-facing wings in remaining legal
  // pockets, instead of moving a whole block or filling the pedestrian cross.
  const secondaryLimit=metro?68:13;
  let extra=0;
  for(const [block,b] of blocks){
    if(extra>=secondaryLimit||b.park||b.use==="promenade")continue;
    const r=(i:number)=>sample(seed^id,b.x,b.z,i);
    const side=r(14510)<.5?-1:1,zone=b.zone??"residential";
    const k:InfillKind=zone==="commerce"?"shop":zone==="industrial"?"workshop":zone==="civic"?"civic":"rowhouse";
    const style=schemes[k as keyof typeof schemes],roll=r(14511);
    const w=aligned(6.5+roll*2.7),d=aligned(4.6+roll*1.6);
    // Keep an open 3.2m cross inside each 50m block, plus original routes.
    const options=[[side*15,14],[-side*15,14],[side*15,-14],[-side*15,-14],
      [side*15,7],[-side*15,-7],[side*8,15],[-side*8,-15],
      [side*15,-7],[-side*15,7]];
    for(const [dx,dz] of options){
      const p={x:aligned(b.x+dx),z:aligned(b.z+dz),w,d};
      const front=(dz>0?-1:1) as -1|1;
      const landing={x:p.x,z:p.z+front*(d*.5+1.6),w:2.1,d:3.2};
      if(!usable(p)||!open(landing)||shore(landing.x,landing.z)<2.1||oldRoad(landing.x,landing.z)<3.7)continue;
      buildings.push(newShell({p,id:block+"#annex",block,kind:k,front,
        color:style.walls[Math.floor(r(14512)*style.walls.length)],roll}));
      prohibit(padded(p,1.45));prohibit(padded(landing,.7));extra++;break;
    }
  }
  // Existing open spaces get extra gardens or service pockets only once the
  // old parking/paths are reserved. Keep the legacy objects stable.
  let gardens=0;
  for(const [block,b] of blocks){
    if(gardens>=(metro?55:12)||b.park||b.yard||b.use==="promenade")continue;
    const roll=sample(seed^id,b.x,b.z,14522),side=roll<.5?-1:1;
    const at=[[side*14,9],[-side*14,-9],[side*9,14],[-side*9,-14]];
    for(const [dx,dz] of at){
      const p={x:aligned(b.x+dx),z:aligned(b.z+dz),w:5.7,d:5.1};
      if(!usable(p))continue;
      publicLots.push({...p,id:block+"#garden",block,kind:"court",front:(dz>0?-1:1) as -1|1,
        height:0,color:0x72824b,roof:0x52534e,roll});
      prohibit(padded(p,1.1));gardens++;break;
    }
  }
  return [...buildings,...publicLots];
}

const index = new WeakMap<readonly Infill[],Map<string,Infill[]>>();
function getIndex(a:readonly Infill[]) {
  let bins=index.get(a);
  if(!bins){
    bins=new Map();
    index.set(a,bins);
    for(const p of a)for(const key of binsOf(padded(p,2.1)))insert(bins,key,p);
  }
  return bins;
}
export function localInfill(a:readonly Infill[],x:number,z:number){return getIndex(a).get(grid(x,z))??[];}
/** Exact rectangular broadphase for terrain foundation batches. */
export function infillInBounds(a:readonly Infill[],minX:number,maxX:number,minZ:number,maxZ:number):Infill[]{
  const b=getIndex(a),found=new Set<Infill>();
  for(let x=Math.floor(minX/32);x<=Math.floor(maxX/32);x++)for(let z=Math.floor(minZ/32);z<=Math.floor(maxZ/32);z++)
    for(const q of b.get(x+","+z)??[])if(isInfillBuilding(q.kind)&&q.x+q.w*.5>=minX&&q.x-q.w*.5<=maxX&&q.z+q.d*.5>=minZ&&q.z-q.d*.5<=maxZ)found.add(q);
  return [...found];
}
export function visibleInfill(a:readonly Infill[],p:Point,budget:number):Infill[]{
  const b=getIndex(a),found=new Set<Infill>();
  const lowX=Math.floor((p.x-44)/32), highX=Math.floor((p.x+44)/32);
  const lowZ=Math.floor((p.z-52)/32), highZ=Math.floor((p.z+52)/32);
  for(let x=lowX;x<=highX;x++)for(let z=lowZ;z<=highZ;z++)
    for(const q of b.get(x+","+z)??[])if(isInfillBuilding(q.kind)&&Math.abs(q.x-p.x)<43&&Math.abs(q.z-p.z)<51)found.add(q);
  return [...found].sort((a,b)=>((a.x-p.x)**2+(a.z-p.z)**2)-((b.x-p.x)**2+(b.z-p.z)**2)||
    a.x-b.x||a.z-b.z).slice(0,budget).sort((a,b)=>a.x-b.x||a.z-b.z);
}

export function infillWalls(plot:Infill):InfillWall[]{
  const {x,z,w,d,front}=plot, parts:InfillWall[]=[];
  const wall=(horizontal:boolean,fixed:number,lo:number,hi:number,frontWall=false)=>{
    if(hi-lo<.08)return;
    const n=Math.ceil((hi-lo)/2.37),width=(hi-lo)/n;
    for(let i=0;i<n;i++){
      const v=lo+(i+.5)*width;
      parts.push({x:horizontal?v:fixed,z:horizontal?fixed:v,w:horizontal?width:.38,d:horizontal?.38:width,
        height:2.67,type:(frontWall||i%3===1)&&plot.kind!=="garage"?"window":"wall"});
    }
  };
  const door=plot.kind==="garage"?2.45:1.88;
  const face=z+front*d*.5;
  wall(true,z-front*d/2,x-w/2,x+w/2);
  wall(true,face,x-w/2,x-door/2,true);
  wall(true,face,x+door/2,x+w/2,true);
  parts.push({x,z:face,w:door,d:.38,height:2.67,type:"door"});
  for(const side of [-1,1])wall(false,x+side*w/2,z-d/2+.18,z+d/2-.18);
  return parts;
}
