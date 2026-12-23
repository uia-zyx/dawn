import { visibleInfill, type Infill } from "./urbanInfill";
import { interiorFloor, siteFloorFinish, infillFloorFinish } from "./interiorFloor";
import type { SurfaceFamily } from "../config/pbrSurfaces";
import { drawInfill } from "./urbanInfillView";
import { buildingDecay } from "./urbanDecay";
import { urbanSkin, drawUrbanRoof, drawUrbanStorey, urbanSurfaceFamily } from "./urbanArchitecture";
import { peaceful } from "../config/episode";
import { valleyLight } from "../config/valleyLight";
import { lane, storey, progress } from "./stairs";
import { sites, ruinKey, townDistrictAt, elevation } from "./region";
import { localBunkerType } from "../systems/bunkers";
import { sample, seedKey } from "./scenery";
import { world } from "./state";
import { destroyed, presentInfill, wallColors } from "./world";
import { lowPower, structures } from "./render";
import {vehicleRenderPose} from "./vehiclePresentation";
import {vehicleRoofView,roofObscuresVehicle} from "../config/vehicleRoofReveal";

let layout="",lastX=Infinity,lastZ=Infinity,lastFocusX=Infinity,lastFocusZ=Infinity,lastElapsed=-Infinity,lastStamp="";
export function buildings() {
  const p = world.player;
  const car=p.car?vehicleRenderPose(p.car):undefined;
  const focus=car??p;
  const glow=valleyLight(world.dayTime,world.weatherIndex===4?1:0);
  const quiet=peaceful(world.episode);
  const lit=glow.dark+glow.sunset>.34;
  const warm=glow.sunset>.5;
  // Stationary views need no repeated site/infill scan, sort, or string
  // signature. Restoring from a film still enables the existing batch.
  const signature=world.seed+"|"+Number(quiet)+"|"+Number(lit)+"|"+Number(warm)+"|"+
    world.floor+"|"+sites.length+"|"+destroyed.size+"|"+(car?`${car.angle},${car.panels?.front??0},${car.panels?.rear??0},${car.style}`:"");
  structures.mesh.setEnabled(structures.count>0);
  if(p.x===lastX&&p.z===lastZ&&focus.x===lastFocusX&&focus.z===lastFocusZ&&signature===lastStamp&&world.elapsed>=lastElapsed)return;
  lastX=p.x;lastZ=p.z;lastFocusX=focus.x;lastFocusZ=focus.z;lastStamp=signature;lastElapsed=world.elapsed;
  const view=car?vehicleRoofView(car,elevation(car.x,car.z)):undefined;
  const nearby: Array<{site:typeof sites[number]; near:boolean; inside:boolean; occluded:boolean; side:number}>= [];
  let stamp=world.seed+"|"+Number(quiet)+"|"+Number(lit)+"|"+Number(warm)+"|"+world.floor;
  for (const site of sites) {
    const {x,z,radius:r,floors:n,kind}=site;
    const dx=Math.abs(p.x-x), rawZ=p.z-z, dz=Math.abs(rawZ);
    if(dx>42||dz>48||destroyed.has(ruinKey(site)))continue;
    const inside=dx<r+.7&&dz<r+.7;
    // Keep the roof-cutaway behavior and visible side; only rebuild when
    // either actually changes, not for every animation frame.
    const roofHeight=n*storey;
    const roofPeak=n===1&&![0,8,12,13].includes(kind)&&!site.urban?r*.27+.3:.7;
    const occluded=!inside&&(dx<r+1&&rawZ<0&&dz<r+2.75*n+2||
      !!view&&roofObscuresVehicle(view,{x,z,halfW:r+.7,halfD:r+.7,height:roofHeight,peak:roofPeak}));
    const near=dx*dx+dz*dz<900;
    const side=p.x>x?1:-1;
    stamp+="|"+x+","+z+","+r+","+n+","+kind+","+Number(inside)+","+Number(occluded)+","+Number(near)+","+side;
    nearby.push({site,near,inside,occluded,side});
  }
  const local=townDistrictAt(p.x,p.z);
  const pieces=local&&Math.max(Math.abs(p.x-local.hub.x),Math.abs(p.z-local.hub.z))<=local.extent+46 ?local.infill:undefined;
  const interiorInfill:Infill[]=[];
  const infill=pieces?visibleInfill(pieces,p,lowPower?14:27).filter(q=>{
    if(!presentInfill(q))return false;
    const dx=Math.abs(p.x-q.x),dz=p.z-q.z;
    const inside=dx<q.w*.5+.55&&Math.abs(dz)<q.d*.5+.67;
    const hidden=dx<q.w*.5+.8&&dz<0&&-dz<q.d*.5+q.height+1.25||
      !!view&&roofObscuresVehicle(view,{x:q.x,z:q.z,halfW:q.w*.5+.23,halfD:q.d*.5+.23,height:q.height,peak:q.kind==="rowhouse"?1.25:.35});
    stamp+="|infill:"+q.id+":"+Number(inside)+":"+Number(hidden)+":"+Number(Math.hypot(p.x-q.x,p.z-q.z)<30);
    if(inside||hidden)interiorInfill.push(q);
    return !inside&&!hidden;
  }):[];
  structures.mesh.setEnabled(structures.count>0);
  if(stamp===layout)return;
  layout=stamp;
  structures.begin();
  // Preserve the local interior even if distant facades exhaust the shared batch.
  for(const q of interiorInfill){
    for(const panel of interiorFloor(q.w,q.d,1,infillFloorFinish(q.kind),storey))
      structures.box(q.x+panel.x,panel.y,q.z+panel.z,panel.w,panel.h,panel.d,panel.color,0,0,0,panel.surface);
  }
  nearby.sort((a,b)=>Number(b.inside)-Number(a.inside));
  const seed = seedKey(world.seed);
  for(const {site,inside,occluded,near,side} of nearby){
    const {x,z,radius:r,floors:n,kind}=site;
    const s=site;
    const district=townDistrictAt(x,z);
    const urban=s.urban||kind>=14&&kind<=16&&district;
    const skin=urban?urbanSkin(seed,x,z,kind,s.landmark==="office",district?.identity):undefined;
    const decay=!quiet&&skin?buildingDecay(seed,x,z,district?.identity):0;
    const collapse=decay>.74&&n>=4;
    const brokenSide=sample(seed,x,z,9366)>.46?1:-1;
    const box = (
      a: number,
      h: number,
      b: number,
      w: number,
      y: number,
      d: number,
      c: number,
      material?: SurfaceFamily,
    ) => structures.box(x + a, h, z + b, w, y, d, c,0,0,0,material??(skin?urbanSurfaceFamily(skin,c,w,y,d):undefined));
    if(occluded){
      if(!s.compound)for(const panel of interiorFloor(r*2,r*2,1,siteFloorFinish(kind,s.landmark==="office"),storey))
        box(panel.x,panel.y,panel.z,panel.w,panel.h,panel.d,panel.color,panel.surface);
      continue;
    }
    const w = 2 * r + 1,
      paint = s.urban ? [0x9a8f7e,0xb3a38b,0x897d6c,0xa27059,0x848582][Math.floor(sample(seed,x,z,860)*5)]
        : wallColors[(kind + Math.abs(Math.floor(z))) % wallColors.length];
    for (
      let level = inside ? 0 : 1;
      level < (inside ? world.floor - 1 : n);
      level++
    ) {
      if(!inside&&skin){
        drawUrbanStorey(box,seed,x,z,r,level,skin,collapse&&level===n-1?brokenSide:side,near,lit,warm,quiet,decay,collapse&&level===n-1);
        continue;
      }
      const y = level * 2.8;
      box(0, y, 0, w + 0.4, 0.28, w + 0.45, 0x6a6860);
      if (inside) {
        for (const side of [-1, 1]) {
          box(0, y + 1.4, side * r, w, 2.7, 0.45, paint);
          box(side * r, y + 1.4, 0, 0.45, 2.7, w, paint);
        }
      } else box(0, y + 1.4, 0, w, 2.7, w, paint);
      for (let i = -r + 2; i <= r - 2; i += 3) {
        const light = (k: number) => {
          const windowOn=lit && sample(seed,x+k+level,z,861)>(quiet?.67:.91);
          return windowOn ? [0xffc575,0xd99056,0xffd498][Math.floor(sample(seed,x+k,z+level,862)*3)]
            : warm?[0x463747,0x594050,0x564350][Math.floor(sample(seed,x+k,z+level,863)*3)]:0x394b59;
        };
        box(i, y + 1.48, r + 0.54, 1.7, 1.46, 0.1, light(i));
        box(i, y + 1.48, r + 0.61, 0.09, 1.46, 0.12, 0xc9bd9e);
        box(i, y + 0.7, r + 0.65, 2, 0.12, 0.38, 0xd3c6b5);
        if(near&&s.urban&&i%2===0&&level%2===0){
          box(i-.65,y+1.48,r+.636,.10,1.31,.11,0xd4bea0);
          box(i,y+1.17,r+.612,1.63,.085,.076,0xa99b86);
          if(!quiet&&sample(seed,x+i,z+level,867)>.70)
            box(i+.54,y+1.65,r+.62,.34,.38,.095,0x4e524e);
        }
        if ((i + r) % 9 === 5) {
          box(i, y + 0.26, r + 1, 2.6, 0.19, 1.2, 0xbdb7a1);
          box(
            i,
            y + 0.7,
            r + 1.58,
            2.6,
            0.79,
            0.13,
            level % 2 ? 0x627875 : 0x905143,
          );
        }
        box(
          side * (r + 0.54),
          y + 1.5,
          i,
          0.1,
          1.42,
          1.6,
          light(i + 3),
        );
      }
    }
    if (inside) {
      const h = storey * (world.floor - 1);
      // Compounds already have their individual authored role-specific
      // flooring. Ordinary buildings need a real floor instead of the
      // exterior landscape mesh, even at their street-level entrance.
      if(!s.compound)for(const panel of interiorFloor(r*2,r*2,world.floor,siteFloorFinish(kind,s.landmark==="office"),storey))
        box(panel.x,panel.y,panel.z,panel.w,panel.h,panel.d,panel.color,panel.surface);
      for (const lower of [world.floor - 1, world.floor]) {
        if (lower < 1 || lower >= n) continue;
        const a = lane(lower);
        for (let i = 0; i < 16; i++) {
          const z = (i + 0.5) / 4,
            y = storey * (lower - 1 + progress(lower, z));
          box(a, y - 0.075, z, 1.42, 0.16, 0.25, 0xaca394);
          box(a, y + 0.013, z, 1.39, 0.025, 0.04, i % 4 ? 0x574b3e : 0xffb23d);
          if (i % 3 === 0)
            box(a - 0.69, y + 0.36, z, 0.065, 0.75, 0.065, 0x51483c);
          box(a - 0.69, y + 0.75, z, 0.09, 0.19, 0.26, 0xcc8b38);
        }
      }
      const roomColor=kind===2?0xa9a694:kind===3?0x727870:
        [0x807763,0x9c8170,0x798474][Math.floor(sample(seed,x,z,world.floor)*3)];
      for(const side of [-1,1]) {
        // Trim sits on the existing wall; door and stair lanes remain open.
        box(side*(r-.11),h+.14,0,.15,.22,r*1.83,0x483e35);
        box(side*(r-.12),h+.54,-r*.55,.08,.54,r*.52,roomColor);
        box(side*(r-.11),h+.52,r*.56,.08,.48,r*.52,roomColor);
        for(let i=0;i<4;i++) box(side*(r-.095),h+.3+i*.16,-r*.48,.10,.045,.93,0x514b44);
      }
      if(kind===2 || kind===3) {
        const tint=kind===2 ? 0x627f80 : localBunkerType(s,world.seed)==="occupied"?0x9d8b63:0x535e5a;
        box(r-1.6,h+.024,-r*.45,2.25,.04,2.3,tint);
        box(r-.27,h+1.18,-r*.6,.08,.26,1.06,0xb7b097);
      } else {
        const colors=[0xa6644b,0x466f74,0x8c7848];
        const shade=colors[Math.floor(sample(seed,x+world.floor,z,52)*3)];
        box(r*.55,h+.024,-r*.55,Math.min(r*.48,2.8),.042,Math.min(r*.63,3.8),shade);
        for(let n=0;n<4;n++) box(r*.55,h+.048,-r*.55+(n-1.5)*.41,Math.min(r*.44,2.65),.012,.045,0xd1ad7c);
      }
      if (n > 1) {
        box(
          1.8,
          h + 0.023,
          -0.4,
          2.4,
          0.04,
          2,
          [0x865347, 0x405e60, 0xa4774a][world.floor % 3],
        );
        for (let i = 0; i < world.floor; i++)
          box(-3.4 + i * 0.18, h + 0.03, 4.25, 0.1, 0.05, 0.22, 0xffcb50);
      }
      continue;
    }
    const y = n * storey;
    if(skin){drawUrbanRoof(box,seed,x,z,r,y,skin,near,decay,collapse,brokenSide);continue;}
    if(near&&kind===13){
      for(const side of [-1,1]){
        const bx=side*(r*.54),bz=-r*.35;
        for(let l=0;l<7;l++) box(bx,y+.77+l*.62,bz,1.65-Math.sin(l*.44)*.37,.64,1.60-Math.sin(l*.44)*.37,
          l%3?0x65665d:0x858375);
        box(bx,y+5.25,bz,1.72,.23,1.67,0x454947);
        if(quiet||sample(seed,x,z,872)>.63)for(let l=0;l<7;l++){
          const breath=(world.elapsed*.45+l*.37)%2.55;
          box(bx-breath*.59,y+5.45+breath*1.53,bz+breath*.28,.35+breath*.64,.22+breath*.43,.37+breath*.59,
            glow.sunset>.4?0xa48977:0x9fa19b);
        }
      }
    }
    if (n === 1 && ![0, 8, 12, 13].includes(kind)) {
      const metal = [0x834234, 0x445861, 0x466459][Math.abs(Math.floor(x)) % 3];
      for (let i = 0; i <= r; i++)
        box(
          0,
          y + i * 0.27,
          0,
          w + 1,
          0.32,
          w + 1 - 2 * i,
          metal + (i % 2) * 0x080604,
        );
      box(0, y + r * 0.27 + 0.19, 0, w + 1.1, 0.19, 0.5, 0x473d36);
    } else {
      box(0, y, 0, w + 0.6, 0.38, w + 0.6, 0x494e51);
      for (const side of [-1, 1]) {
        box(side * (r + 0.55), y + 0.32, 0, 0.3, 0.52, w + 0.4, paint);
        box(0, y + 0.32, side * (r + 0.55), w + 0.4, 0.52, 0.3, paint);
      }
      for (let i = 0; i < 3; i++) {
        box(-3 + i * 1.8, y + 0.58, 2, 1.4, 0.84, 1.5, 0x868885);
        box(-3 + i * 1.8, y + 1, 2, 1, 0.04, 1, 0x343b40);
      }
      for (let i = -r; i <= r; i += 2)
        box(i, y + 0.21, 0, 0.045, 0.03, w, 0x666666);
    }
    box(3, y + 1.4, -3, 1.15, 3, 1.15, 0x895745);
    box(3, y + 2.97, -3, 1.39, 0.19, 1.39, 0x423e37);
    box(-3, y + 2, -2, 0.09, 4, 0.09, 0x353535);
    for (let i = 0; i < 3; i++)
      box(-3, y + 3 + i * 0.4, -2, 2 - i * 0.4, 0.07, 0.07, 0x333333);
  }
  for(const q of infill){
    const lod=Math.hypot(p.x-q.x,p.z-q.z)<30;
    drawInfill(q,(x,y,z,w,h,d,c)=>structures.box(q.x+x,y,q.z+z,w,h,d,c),!quiet,lod,warm);
  }
  structures.end();
}
