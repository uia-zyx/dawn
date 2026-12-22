import { sample, seedKey } from "./scenery";
import type { Point } from "./types";

export const massifTile = 35_840;
export type MountainRange = Point & {
  name: string; major: number; minor: number; sin: number; cos: number;
  phase: number; height: number; snowline: number;
};
type Noise = (x:number,z:number) => number;
export const smooth = (n:number) => {
  const x = Math.max(0, Math.min(1, n));
  return x*x*(3-2*x);
};

export function mountainRange(name:string, p:Point, angle:number, major:number, minor:number,
  height:number, phase:number):MountainRange {
  return {...p,name,major,minor,sin:Math.sin(angle),cos:Math.cos(angle),height,phase,
    snowline:height*.255};
}

export function massifsForSeed(seed:string) {
  const key=seedKey(seed);
  const cells=new Map<string,MountainRange|undefined>();
  let lastA=Infinity,lastB=Infinity,current:MountainRange|undefined;
  const first=["Серый", "Каменный", "Ветровой", "Белый", "Дальний", "Кедровый"];
  const second=["хребет", "кряж", "массив", "предел"];
  return (x:number,z:number) => {
    const a=Math.floor(x/massifTile), b=Math.floor(z/massifTile);
    if(a!==lastA||b!==lastB){
      lastA=a;lastB=b;
      const id=a+":"+b;
      if(!cells.has(id)){
        // Keep the entire footprint inside its tile and well away from the established prologue.
        const center={x:(a+.5)*massifTile+(sample(key,a,b,1201)-.5)*15_000,
          z:(b+.5)*massifTile+(sample(key,a,b,1202)-.5)*15_000};
        const roll=(lane:number)=>sample(key,a,b,1203+lane);
        const range=roll(0)<.31&&Math.hypot(center.x,center.z)>22_000
          ? mountainRange(first[Math.floor(roll(1)*first.length)]+" "+second[Math.floor(roll(2)*second.length)],
              center,roll(3)*Math.PI,2800+roll(4)*1700,1350+roll(5)*1100,100+roll(6)*72,roll(7)*Math.PI*2)
          : undefined;
        if(cells.size>=128)cells.delete(cells.keys().next().value!);
        cells.set(id,range);
      }
      current=cells.get(id);
    }
    return current;
  };
}

function rangeCoordinates(range:MountainRange,x:number,z:number) {
  const dx=x-range.x,dz=z-range.z;
  if(Math.abs(dx)>=range.major||Math.abs(dz)>=range.major)return;
  const u=(dx*range.cos+dz*range.sin)/range.major;
  const v=(-dx*range.sin+dz*range.cos)/range.minor;
  const r=Math.hypot(u,v);
  if(r<1)return {u,v,r};
}

export function withinMassif(range:MountainRange|undefined,x:number,z:number) {
  return !!range&&!!rangeCoordinates(range,x,z);
}

export function mountainRelief(range:MountainRange,x:number,z:number,noise:Noise) {
  const uv=rangeCoordinates(range,x,z);
  if(!uv)return 0;
  const {u,v,r}=uv;
  // Fold a broad central ridge and two lower side spurs; cut down the saddles
  // and erode channels on multiple scales instead of scattering isolated cones.
  const cross=v-Math.sin(u*6+range.phase)*.18;
  const spine=Math.max(0,1-Math.abs(cross)*1.95);
  const spurs=Math.max(0,1-Math.abs(Math.abs(cross)-.48)*3.2);
  const crests=.69+.31*Math.cos(u*11+range.phase);
  const gullies=Math.abs(noise(x/280+41,z/280+31));
  const strata=noise(x/83+11,z/83+20);
  const scree=noise(x/23,z/23);
  const body=.25+.63*spine*crests+.21*spurs-.25*gullies+.13*strata+.035*scree;
  return range.height*smooth((1-r)*1.7)*Math.max(0,body);
}

export function expeditionMassif(trail:Point[]) {
  const i=Math.floor(trail.length*.53);
  if(i<1||i>=trail.length-1)return;
  const p=trail[i], a=trail[i-1], b=trail[i+1];
  const angle=Math.atan2(b.z-a.z,b.x-a.x);
  return mountainRange("Северный перевал", {
    x:p.x-Math.sin(angle)*760,z:p.z+Math.cos(angle)*760,
  },angle+.19,4450,2100,163,1.58);
}

type CampBasin = MountainRange & { paths: Array<readonly [Point,Point]> };
export function campBasin(center:Point, trail:Point, clue:Point, bus:Point):CampBasin {
  const rim=mountainRange("Ущелье Каменный Лог",center,0,320,215,72,.72);
  return {...rim,snowline:64,paths:[
    [{x:center.x,z:center.z-32},{x:center.x,z:center.z-95}],
    [{x:center.x,z:center.z+21},trail],[trail,clue],[clue,bus],
  ]};
}
export function campFootpath(basin:CampBasin,x:number,z:number) {
  let nearest=Infinity;
  for(const [a,b] of basin.paths){
    const dx=b.x-a.x,dz=b.z-a.z;
    const t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1)));
    nearest=Math.min(nearest,Math.hypot(x-a.x-dx*t,z-a.z-dz*t));
  }
  return nearest;
}
export function campRim(basin:CampBasin,x:number,z:number,trailDistance:number,noise:Noise) {
  const dx=x-basin.x,dz=z-basin.z;
  const r=Math.hypot(dx,dz),angle=Math.atan2(dz,dx);
  const reach=101+19*Math.sin(2*angle+.8)+9*Math.cos(5*angle-.4);
  const walls=.7+.2*Math.cos(angle*3-.14)+.13*Math.sin(angle*5);
  const shoulders=smooth((r-35)/49)*(1-smooth((r-reach)/124));
  const stone=3.8*noise(x/26,z/26)+1.2*noise(x/8,z/8);
  return Math.max(0,basin.height*walls*shoulders+stone*shoulders)*smooth((trailDistance-5)/40);
}
