import { paintSwings, seatPose } from "../systems/seat";
import { humanPose, meleePoseDuration, poseState } from "./humanPose";
import { cameraDepth, screenToGroundZ } from "../config/cameraView";
import { drawRain } from "./rainVisual";
import { cityDrivers, cityPedestrians } from "../systems/cityLife";
import { junctionPhase } from "./cityRoutes";
import { chunks } from "./world";
import { infectedLook, infectedSeed } from "../config/infectedLook";
import { scaleColor, civilianLook } from "../config/polish";
import { disarmed, scriptActor } from "../systems/episode";
import { episodeMap } from "./episodeLayout";
import { emptyPanels, lostWheelCount } from "../config/vehiclePhysics";
import { waterDepth } from "./river";
import { atBuilding } from "./region";
import { roleOf, survivorFloor, survivorHeight } from "../systems/survivors";
import { renderLure } from "../systems/lure";
import { playerHeight } from "./stairs";

import { buildings } from "./buildings";
import { elevation } from "../engine/region";
import { drawZones } from "../systems/anomalies";
import { drawTrailCamps, isCampSeated } from "../systems/encounterCamps";
import { drawAnimals } from "./animalModels";
import { paintSeated } from "./campPeople";
import { drawFires } from "../systems/camp";
import { swimming } from "./river";
import { bodyVolumes, camera, dynamic, lowPower } from "../engine/render";
import type { Car, Person, Point } from "../engine/types";
import { weapons } from "../config/weapons";
import { dist } from "../engine/math";
import { sky, snowAt, weatherParticles } from "../systems/weather";
import { beacon } from "../engine/map";
import { world } from "../engine/state";
let elevations=new WeakMap<Point,number>();
export function localBox(
  entity: Point & { angle?: number },
  lx: number,
  y: number,
  lz: number,
  w: number,
  h: number,
  d: number,
  color: number,
  scale = 1,
  rounded = false,
  pitch = 0,
  roll = 0,
  articulated = false,
) {
  let a = entity.angle || 0;
  let c = Math.cos(a);
  let s = Math.sin(a);

  let base=elevations.get(entity);
  if(base===undefined) {
    const raised="heightOffset" in entity&&typeof entity.heightOffset==="number"?entity.heightOffset:0;
    base = world.state === "film" ? 0 : (entity === world.player ? playerHeight() : raised)
      + elevation(entity.x, entity.z) + (!("vehicleVisual" in entity) && !("fuel" in entity) && swimming(entity) ? -.64 : 0);
    elevations.set(entity,base);
  }
  const batch=rounded&&bodyVolumes.count<bodyVolumes.capacity?bodyVolumes:dynamic;
  const heightScale=!articulated && entity === world.player && world.crouching ? .68 : 1;
  batch.box(
    entity.x + (lx * c + lz * s) * scale,
    base + y * scale * heightScale,
    entity.z + (-lx * s + lz * c) * scale,
    w * scale,
    h * scale * heightScale,
    d * scale,
    color,
    a,pitch,roll,
  );
}

/** Body parts use shared rounded volumes close up; tiny markings and
 * distant figures retain the low-cost box primitives. */
export const localBody:typeof localBox=(entity,x,y,z,w,h,d,color,scale=1)=>
  localBox(entity,x,y,z,w,h,d,color,scale,world.state==="film" ||
    Math.abs(entity.x-world.player.x)+Math.abs(entity.z-world.player.z)<(lowPower?22:38));

const infectedLooks=new WeakMap<Person,ReturnType<typeof infectedLook>>();
/** A single human-sized low-poly rig for standing and fallen infected. */
function drawInfected(e: Person, fall=0) {
  if(world.state!=="film" && dist(e,world.player)>56)return;
  // Do not sample animated positions on subsequent frames. Legacy saves
  // receive the same stable identity the first time this figure is drawn.
  const seed=e.appearanceSeed??=infectedSeed(e);
  let look=infectedLooks.get(e);
  if(!look){look=infectedLook(seed,e.type);infectedLooks.set(e,look);}
  const v=look, near=world.state==="film" || dist(e,world.player)<(lowPower?14:28);
  const phase=e.step+v.gait;
  const stride=fall?0:Math.sin(phase)*(e.type==="runner"?.18:.12);
  const rise=fall?0:Math.abs(stride)*.3;
  const bend=fall*fall*Math.PI/2, cosine=Math.cos(bend), sine=Math.sin(bend);
  const lilt=fall?0:Math.sin(phase*.5)*.045*v.side;
  const detail=near && (fall<.7 || !lowPower);
  const b=(x:number,y:number,z:number,w:number,h:number,d:number,col:number)=>{
    const y0=y*v.height, z0=z+(y>.75 ? .045+v.reach*.10 : 0), h0=h*v.height;
    const put=Math.min(w,h,d)>.075 ? localBody : localBox;
    put(e,x*v.build+lilt*y,
      Math.max(.045,(h0*cosine+d*sine)*.49,.025+y0*cosine-z0*sine+.15*sine+rise),
      z0*cosine+y0*sine,
      w*v.build,h0*cosine+d*sine,d*cosine+h0*sine,col);
  };
  if(world.state!=="film"&&!fall)localBox(e,0,.045,.02,.72,.027,.58,0x3e4638);
  const skin=(e.flash??0)>.02?0xeed2bd:v.skin;
  for(const s of [-1,1]){
    const pace=s*stride+(s===v.side ? stride*.20 : 0);
    b(s*.16,.35,pace,.255,.59,.30,v.pants);
    b(s*.16,.12,pace+.057,.29,.19,.40,v.boot);
    if(detail&&v.wear>.22&&s===v.side)b(s*.16,.28,pace+.153,.12,.082,.021,v.marks);
  }
  const short=v.outfit==="denim"||v.outfit==="hoodie"||v.outfit==="plaid";
  b(0,short?.98:.89,0,.68,short?.60:.76,.435,v.coat);
  b(0,1.30,.025,.225,.205,.23,skin);
  if(detail){
    const seam=v.outfit==="mechanic"||v.outfit==="roadwork" ? v.marks : scaleColor(v.coat,.79);
    b(0,1.02,.224,.059,.43,.018,seam);
    b(0,1.23,.226,.20,.11,.022,v.shirt);
    if(v.outfit==="office"){
      b(.006,1.104,.241,.052,.223,.022,v.marks);
      b(.203,1.092,.228,.120,.108,.028,scaleColor(v.coat,1.15));
    }else if(v.outfit==="medic"||v.outfit==="mechanic"){
      b(-.185,1.13,.230,.158,.083,.027,v.marks);
      b(.18,.93,.231,.151,.117,.035,scaleColor(v.coat,1.10));
    }else if(v.outfit==="roadwork"){
      b(0,.935,.231,.61,.077,.022,v.marks);
      b(v.side*.222,1.125,.229,.114,.28,.028,v.marks);
    }else{
      b(v.side*.218,1.056,.228,.105,.22,.022,seam);
      if(v.outfit==="plaid"){
        b(0,.94,.229,.60,.048,.022,v.marks);
        b(0,1.143,.235,.59,.035,.021,v.marks);
      }
    }
    // Frayed asymmetrical hem and a sleeve cuff, no visible wounds.
    if(v.wear>.36){
      b(-v.side*.234,short?.69:.56,.187,.135,.064,.070,scaleColor(v.coat,.81));
      b(v.side*.175,short?.80:.68,.229,.129,.072,.020,v.marks);
    }
  }
  const swing=Math.sin(phase+.54)*.10;
  for(const s of [-1,1]){
    const forward=v.reach*(s===v.side?1:.53)+s*swing;
    const armY=s===v.side?1.014:.893;
    b(s*.409,armY,forward*.55,.184,.324,.36,v.coat);
    b(s*.422,armY-.089,forward+.090,.166,.223,.275,s===v.side&&v.wear>.55?skin:v.coat);
    b(s*.429,armY-.124,forward+.232,.132,.153,.175,skin);
  }
  b(v.side*.032,1.576,.068,.51,.475,.454,skin);
  // Hair silhouette reads from the normal top-down game camera.
  if(v.cut!==4){
    b(v.side*.025,1.812,.015,.52,v.cut===2?.117:.088,.466,v.hair);
    if(v.cut===1||v.cut===3)b(v.side*.033,1.63,-.173,v.cut===3?.527:.443,v.cut===3?.349:.223,.109,v.hair);
    if(v.cut===2)b(-v.side*.163,1.734,.142,.206,.158,.228,v.hair);
    if(v.cut===3)b(v.side*.253,1.587,-.004,.095,.34,.294,v.hair);
    if(v.cut===5){
      b(0,1.82,.028,.526,.10,.465,v.coat);
      b(v.side*.02,1.783,.245,.47,.055,.194,v.coat);
    }
  }
  if(detail){
    const eyes=0x343936;
    b(-.10,1.618,.298,.061,.055,.02,eyes);
    b(.13,1.602,.299,.061,.048,.02,eyes);
    b(.022,1.538,.313,.068,.079,.049,scaleColor(skin,.90));
    b(.018,1.463,.295,.131,.035,.019,scaleColor(skin,.65));
    if(v.wear>.73)b(v.side*.174,1.526,.30,.103,.057,.020,scaleColor(skin,.76));
  }
}

type Joint={x:number;y:number;z:number};
const joint=(x:number,y:number,z:number):Joint=>({x,y,z});
const blendJoint=(a:Joint,b:Joint,t:number)=>joint(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t,a.z+(b.z-a.z)*t);

export function drawPerson(e: Person & {heightOffset?:number}, zombie = false, player=e===world.player) {
  if(zombie)return drawInfected(e);
  const seat=player?seatPose():undefined;
  if(seat)e={...e,x:seat.x,z:seat.z,angle:seat.angle,
    heightOffset:seat.y-.72-elevation(seat.x,seat.z)};
  const civilian=e.type==="civilian", film=world.state==="film";
  const outfit=civilianLook(e.outfit??0);
  const skin=0xe7ae7b, shirt=civilian?outfit.coat:0x70683b, pants=0x27364b, boot=0x242826;
  const a=player?poseState(world.player):undefined;
  const near=film||Math.abs(e.x-world.player.x)+Math.abs(e.z-world.player.z)<(lowPower?18:29);
  const weapon=weapons[world.currentWeapon];
  const elapsed=film?e.step/9:world.elapsed;
  const meleeAge=elapsed-(a?.meleeAt??-1e6);
  const hurtAge=elapsed-(a?.hurtAt??-1e6);
  const pose=humanPose({time:elapsed+(player?0:(e.outfit??0)*.39), phase:a?.phase??e.step,
    move:a?.move??(e.moving?1:0),run:a?.run??(film&&e.moving?.74:0),
    low:a?.low??0,swim:a?.swim??0,strafe:a?.strafe??0,forward:a?.forward??1,
    aim:!civilian?(player?a?.aim??0:.68):0,
    reload:player&&world.reloadTime>0?1-world.reloadTime/weapon.reload:0,
    melee:player&&meleeAge>=0&&meleeAge<meleePoseDuration?meleeAge/meleePoseDuration:0,
    hit:player?(hurtAge>=0?Math.max(0,1-hurtAge/.43):0):(e.flash??0)*4,
    recoil:player?world.flash/.095:0,health:e.hp});
  const put=(p:Joint,w:number,h:number,d:number,col:number,pitch=0,roll=0)=>
    localBox(e,p.x,p.y,p.z,w,h,d,col,1,near&&Math.min(w,h,d)>.068,pitch,roll,true);
  const rotate=(p:Joint,pitch:number,center:Joint)=>{
    const y=p.y-center.y,z=p.z-center.z,c=Math.cos(pitch),s=Math.sin(pitch);
    return joint(p.x,center.y+y*c-z*s,center.z+y*s+z*c);
  };
  const chest=(x:number,y:number,z:number)=>{
    const p=rotate(joint(x,y,z),seat ? -.08+seat.swing*.38 : pose.lean,joint(0,.71,0));
    return seat?joint(p.x,p.y+pose.bob*.35,p.z):joint(p.x+pose.sway,p.y+pose.bob-pose.drop,p.z);
  };
  const b=(x:number,y:number,z:number,w:number,h:number,d:number,col:number)=>
    put(chest(x,y,z),w,h,d,col,seat?-.08+seat.swing*.38:pose.lean);
  const bone=(a:Joint,b:Joint,w:number,d:number,col:number)=>{
    if(a.y>b.y)[a,b]=[b,a];
    const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z,length=Math.hypot(x,y,z);
    if(length<.012)return;
    put(blendJoint(a,b,.5),w,length+.065,d,col,Math.asin(z/length),Math.atan2(-x,y));
  };

  if(!film&&!seat&&pose.guard<.45)localBox(e,0,.052,.025,.79,.023,.55,0x354734);
  else if(!seat&&pose.guard>=.45 && player){
    // Surface strokes and widening wake stay above world water, independent
    // of the lowered character origin used by swimming.
    const surface=waterDepth(e)+.64;
    const wave=(elapsed*1.5)%1;
    put(joint(0,surface-.035,-.38-wave*.48),.43+wave*.52,.015,.075,0x709a9d);
    for(const side of [-1,1]){
      const stroke=pose.stroke(side);
      put(joint(stroke.x,surface-.03,stroke.z-.12),.20,.018,.37,0x799fa1);
    }
  }

  for(const s of [-1,1]){
    const f=pose.leg(s);
    const foot=seat?joint(s*.18,.29+Math.max(0,seat.swing)*.22,.47+seat.swing*.32):joint(f.x,f.y,f.z);
    const hip=chest(s*.15,.72,-.03);
    const knee=seat?joint(s*.17,.65,.42+seat.swing*.19):blendJoint(hip,foot,.54);
    if(!seat)knee.z+=f.bend;
    if(near){
      bone(hip,knee,.245,.242,pants);
      bone(knee,foot,.206,.198,pants);
    }else bone(hip,foot,.25,.24,pants);
    put(joint(foot.x,foot.y,foot.z+.039),.27,.19,.38,boot,seat?seat.swing*.75:-.30*(f.y-.11));
  }

  b(0,.95,0,.70,.70,.43,shirt);
  b(0,1.31,.025,.24,.21,.23,skin);
  b(0,1.58,0,.49,.56,.49,skin);
  for(const s of [-1,1])b(s*.10,1.60,.237,.052,.048,.024,0x252b32);

  if(civilian){
    b(0,1.595,-.208,.49,.44,.14,0x42322b);
    b(0,1.83,-.044,.50,.15,.47,0x42322b);
    b(0,1.49,.241,.11,.028,.02,0x863e2c);
    b(0,1.39,.03,.56,.11,.45,shirt);
    b(0,.84,.225,.70,.068,.035,0x42302a);
    b(.18,1.04,.23,.21,.16,.03,0xbc916b);
    b(-.16,1.04,.23,.19,.16,.03,0x413b32);
    b(0,1,-.28,.53,.58,.22,outfit.gear);
  }else{
    b(0,1.84,0,.58,.25,.55,0x36483b);
    b(0,1.755,.25,.60,.09,.29,0x485d42);
    b(0,.98,.22,.57,.56,.13,0x435243);
    b(0,.96,-.28,.59,.65,.27,0x685036);
    b(0,.91,-.45,.32,.28,.12,0x927447);
    b(.39,1.12,.16,.16,.10,.27,0xc66027);
    for(const s of [-1,1])
      b(s*.23,.77,.27,.15,.19,.12,0x74623d);
  }

  const raised=pose.gunAim, kick=pose.recoil;
  const melee=pose.strike+pose.windup*.45;
  const grip=joint(.23-.08*pose.loading-.42*melee,.98+.16*raised-.18*pose.loading+.10*kick-.14*melee,
    .40+.18*raised-.20*pose.loading-.19*kick-.16*melee);
  const long=world.currentWeapon===0?.55:1.04;
  const gunPitch=.35-.42*raised+.58*pose.loading-.34*kick+.48*melee;
  const mount=(x:number,y:number,z:number)=>
    chest(grip.x+x,grip.y+y*Math.cos(gunPitch)-z*Math.sin(gunPitch),
      grip.z+y*Math.sin(gunPitch)+z*Math.cos(gunPitch));
  const held=!seat&&!civilian&&pose.guard<.47;
  for(const s of [-1,1]){
    const shoulder=chest(s*.344,1.19,.02);
    const counter=-pose.gait*s*pose.amplitude;
    let hand=chest(s*.42,.63+Math.abs(counter)*.55,counter+.07);
    if(held&&!civilian){
      const onGun=s>0?mount(0,-.074,.015):
        mount(-.12-.08*pose.magazine,-.035-.29*pose.magazine,long*.30+.05-.18*pose.magazine);
      hand=blendJoint(hand,onGun,s>0?1:1-.53*(a?.run??0));
    }
    if(!seat&&!civilian&&s>0&&(pose.windup>0||pose.strike>0)){
      hand=blendJoint(hand,chest(.45+.20*pose.windup,.97+.12*pose.windup,-.30),pose.windup);
      hand=blendJoint(hand,chest(.18-.20*pose.strike,1.12,.98),pose.strike);
    }
    if(!seat&&pose.guard>0){
      const stroke=pose.stroke(s);
      hand=blendJoint(hand,chest(stroke.x,stroke.y,stroke.z),pose.guard);
    }
    if(seat)hand=seat.kind==="swing"
      ?chest(s*.34,1.14,.20):chest(s*.22,.79,.34);
    const elbow=blendJoint(shoulder,hand,.55);
    elbow.x+=s*.10;elbow.y-=.13;
    if(near){bone(shoulder,elbow,.187,.219,shirt);bone(elbow,hand,.159,.173,shirt);}
    else bone(shoulder,hand,.18,.21,shirt);
    put(hand,.143,.163,.163,skin,pose.lean);
  }

  if(held){
    const gun=(x:number,y:number,z:number,w:number,h:number,d:number,col:number)=>
      put(mount(x,y,z),w,h,d,col,pose.lean+gunPitch);
    gun(0,0,long*.33,.17,.15,long,weapon.color);
    gun(0,-.146,-.075,.115,.22,.13,0x352e26);
    gun(0,.10,.12,.064,.07,.07,0x14191c);
    if(world.currentWeapon===3)gun(0,.13,.14,.12,.11,.39,0x1f2827);
    if(world.currentWeapon===2)gun(0,-.09,.29,.21,.10,.32,0x5d3925);
    if(world.currentWeapon===1||pose.loading>.13)
      gun(-.03-.11*pose.magazine,-.124-.27*pose.magazine,.13-.13*pose.magazine,.12,.23,.147,0x262d29);
    if(kick>.17)gun(0,0,long*.90,.18+kick*.15,.15+kick*.16,.23+kick*.10,0xffdb77);
    if(world.currentWeapon>=4)gun(0,.025,.30,.70,.075,.09,weapon.color);
  }
}

export function drawCar(car: Car) {
  const broken = car.hp <= 0;
  const damage=car.panels??emptyPanels(),wet=waterDepth(car);
  const missing=car.wheelsLost??0;
  const wetWreck=wet>.10||car.wreckKind==="flooded";
  const lift=-Math.min(1.9,wet*.76)-Math.min(.37,(car.bog?.sink??0)*.37)-.035*lostWheelCount(missing);
  car.heightOffset=lift;
  const tiltX=(Number(!!(missing&3))-Number(!!(missing&12)))*.07;
  const tiltZ=(Number(!!(missing&5))-Number(!!(missing&10)))*.06;
  const tint=(paint:number)=>wet>.08?mixCarColor(paint,0x597379,Math.min(.55,wet*.24)):paint;
  const nose=1.99-damage.front*.53, tail=1.99-damage.rear*.49;
  const sideDent=(x:number)=>x<0?damage.left:damage.right;
  const shell=car.wreckKind==="burned"&&!wetWreck?0x49443e:broken?mixCarColor(car.color,0x505054,.55):car.color;
  const color=tint(shell);
  const mud=car.mudCoat??0;
  const rubber=(paint:number)=>mixCarColor(paint,0x5c4733,mud*.72);
  const lowerColor=mixCarColor(color,0x6a523a,mud*.70);
  const utility=car.style==="van"||car.style==="pickup";
  const detailed=!lowPower&&dist(car,world.player)<17;
  const roof=car.style==="van"?2.18:car.style==="pickup"?1.73:1.68;

  const b = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    col: number,
  ) => localBox(car, x, y+x*tiltX+z*tiltZ, z, w, h, d, col);

  // Тень

  if(wet<.12)b(0, 0.07, 0, 2.2, 0.04, 4.3, 0x303637);

  // Кузов

  b(0, .63, (nose-tail)*.5, 1.98, .68, nose+tail-.09, lowerColor);
  for(const z of [-1,1]){
    const panel=z>0?damage.front:damage.rear;
    if(panel>.06) {
      const end=z>0?nose:tail;
      for(let rail=0;rail<4;rail++){
        const x=(rail-1.5)*.39;
        b(x,.79+panel*(rail%2?.28:-.19),z*(end-.12),.43,.14,.44,rail%2?color:0x5b4b42);
      }
    }
  }
  b(0, 0.91, 0.36, 1.92, 0.2, 3.28, color);

  // Flooding does not burn away the cabin: its lowered shell stays
  // intact and is occluded by the ordinary water surface.
  if (!broken || wetWreck || car.wreckKind==="crushed") {
    const squash=broken&&!wetWreck?.19:0;
    b(0, 1.27-squash*.5, -0.22, 1.75, .72-squash, 2.1, tint(wetWreck?0x42545b:0x344957));
    b(0, roof-squash, -0.22, 1.8, 0.18, 2.17, color);
    if(utility) {
      b(0,.92,-1.34,1.94,.37,1.03,color);
      if(car.style==="van") b(0,1.56,-.92,1.94,1.12,1.98,color);
      else for(const side of [-1,1]) b(side*.89,1.17,-1.16,.22,.46,1.28,color);
    }

    // Стойки

    for (let x of [-0.83, 0.83]) {
      for (let z of [-1.17, 0.73]) {
        b(x, 1.3, z, 0.14, 0.73, 0.14, color);
      }
    }
  }

  // Бамперы

  b(0,.43-damage.front*.18,nose,2-damage.front*.32,.22,.15,damage.front>.45?0x53483f:0x7d8588);
  b(0,.43-damage.rear*.18,-tail,2-damage.rear*.32,.22,.15,damage.rear>.45?0x53483f:0x7d8588);
  if(damage.front>.22&&!broken)for(let i=0;i<5;i++)
    b((i-2)*.19,1.30+i*.06,.84-i*.023,.025,.022,.13,0xc3c0b9);

  // Колёса

  for (let x of [-1, 1]) {
    for (let z of [-1.3, 1.3]) {
      const slot=(x>0?2:0)+(z>0?1:0);
      if(missing&(1<<slot)){
        b(x*.94,.39,z,.17,.42,.42,tint(0x756b60));
        b(x*.79,.39,z,.35,.12,.13,tint(0x5c5952));
        continue;
      }
      const dent=sideDent(x),
        a = car.angle,
        s = Math.sin(a),
        c = Math.cos(a);
      const wheel = {
        x: car.x + x * (1-dent*.24) * c + z * s,
        z: car.z - x * (1-dent*.24) * s + z * c,
        angle: a + (z > 0 ? (car.steer ?? 0) : 0) + dent*x*.34,
        heightOffset:lift+x*tiltX+z*tiltZ, vehicleVisual:true,
      };
      if (!detailed) localBox(wheel,0,.43,0,.39,.69,.69,rubber(0x242620));
      for (let j = 0; detailed && j < 12; j++) {
        const phase = (car.wheel ?? 0) + (j * Math.PI) / 6;
        localBox(
          wheel,
          0,
          0.43 + 0.31 * Math.cos(phase),
          0.31 * Math.sin(phase),
          0.38,
          0.2,
          0.2,
          rubber(j % 3 ? 0x1a1b1b : 0x353639),
        );
      }
      localBox(
        wheel,
        x * 0.2,
        0.43 + 0.12 * Math.cos(car.wheel ?? 0),
        0.12 * Math.sin(car.wheel ?? 0),
        0.09,
        0.1,
        0.1,
        0xeee2ca,
      );
      b(x * 1.13, 0.4, z, 0.16, 0.36, 0.36, rubber(0x858887));
    }

    if (!broken) {
      b(x * 0.95, 1.32, 0.56, 0.31, 0.16, 0.22, 0x252a29);
      b(x * 0.87, 1.3, -0.17, 0.085, 0.8, 0.12, color);
      b(x * 0.65, 1.84, -0.25, 0.085, 0.18, 2, 0x292d2f);
      const dent=sideDent(x);
      b(x*(.99-dent*.13), .88-dent*.14, .15,.073,.06,3.3, dent>.3?0x574e44:0xc0ad87);
      if(dent>.14){
        const skin=(.996-dent*.095)*x;
        for(let i=0;i<4;i++)b(skin,.69+i*.075,-.48+i*.13,.09,.062,.61,dent>.44?0x4b4039:0x9b8c76);
        if(dent>.48)b(x*.87,1.33,-.12,.112,.44,.81,0x211d1d);
      }
      for (const z of [-0.9, 0.2])
        b(x * 1.01, 1, z, 0.05, 0.06, 0.24, 0x262524);
    }
    // Фары

    b(x*.65,.76-damage.front*.23,nose-.02,.43,.2,.08,broken||(car.waterlog??0)>=.87||damage.front>(x<0?.35:.58)?0x454947:0xffeda8);

    b(
      x * 0.65,
      0.74,
      -tail+.02,
      0.4,
      0.17,
      0.08,
      broken||(car.waterlog??0)>=.87||damage.rear>(x<0?.66:.43) ? 0x505050 : car.braking ? 0xff5322 : 0xb92325,
    );
  }


}
function mixCarColor(a:number,b:number,t:number) {
  const part=(s:number)=>Math.round((a>>s&255)*(1-t)+(b>>s&255)*t);
  return part(16)<<16|part(8)<<8|part(0);
}
function drawLooseWheel(t:NonNullable<Car["looseWheels"]>[number]){
  const wet=waterDepth(t);
  const wheel={...t,heightOffset:t.height-.35-Math.min(1.7,wet*.70),vehicleVisual:true};
  if(lowPower)localBox(wheel,0,.35,0,.35,.69,.69,0x232524);
  else for(let j=0;j<10;j++){
    const a=t.spin+j*Math.PI/5;
    localBox(wheel,0,.35+.28*Math.cos(a),.28*Math.sin(a),.36,.21,.23,j%3?0x222522:0x373a38);
  }
  localBox(wheel,.17,.35,0,.07,.45,.45,wet>.12?0x4f6166:0x777e7a);
  localBox(wheel,.22,.35,0,.045,.20,.20,0x454947);
}

export function renderModels() {
  elevations=new WeakMap();
  dynamic.begin();
  buildings();
  if(world.episode&&world.episode.step>=2&&episodeMap)for(const p of episodeMap.props){
    if(p.type!=="storyTentTop"||dist(world.player,p)>35)continue;
    if(Math.abs(world.player.x-p.x)<p.w*.5+1&&Math.abs(world.player.z-p.z)<p.d*.5+1)continue;
    const h=elevation(p.x,p.z);
    for(let i=0;i<=7;i++)dynamic.box(p.x,h+p.h+i*.13,p.z,p.w-i*.68,.17,p.d+.50,
      p.color+(i%2?0x030403:0));
  }
  if(!disarmed())drawZones();
  drawFires();
  drawTrailCamps();
  drawAnimals();
  renderLure();
  paintSwings();
  if (world.floor === 1) beacon();
  const activeHouse = atBuilding(world.player);
  {
    for (const s of world.people) {
      if (dist(s, world.player) > 35) continue;
      const house=atBuilding(s), floor=survivorFloor(s);
      if(house&&house===activeHouse){
        if(!s.stair&&floor!==world.floor)continue;
        if(s.stair&&Math.abs(s.stair.lower-world.floor)>1)continue;
      } else if(floor!==1||s.stair)continue;
      const i = s.id,
        npc = { ...s, type: "civilian", outfit: i, heightOffset:survivorHeight(s) };
      if (s.hp <= 0) {
        localBody(npc, 0, 0.24, 0, 0.72, 0.44, 1.52, 0x35454d);
        localBody(npc, 0, 0.27, 0.87, 0.5, 0.5, 0.5, 0xd3986b);
        localBox(npc, 0, 0.52, 0, 0.52, 0.06, 0.14, 0xed4638);
        localBox(npc, 0, 0.53, 0, 0.14, 0.06, 0.52, 0xed4638);
        continue;
      }
      const patient=scriptActor(s.id);
      if(patient?.patient&&dist(s,patient)<.55&&!s.moving){
        localBody(npc,0,.99,-.67,.43,.32,.44,0xd9ae85);
        localBody(npc,0,.99,.31,.82,.26,1.48,0x949e81);
        localBox(npc,0,.94,-.63,.66,.12,.59,0xd4d7ba);
        continue;
      }
      if(isCampSeated(s)){paintSeated(s,localBody,localBox);continue;}
      drawPerson(npc);
      localBody(
        npc,
        0,
        1.9,
        0,
        0.51,
        0.17,
        0.49,
        civilianLook(i).cap,
      );
      localBody(
        npc,
        0,
        1.23,
        0.02,
        0.72,
        0.17,
        0.49,
        s.hostile ? 0xd13323 : s.follow ? 0x3ac889 : 0xe49836,
      );
      const role=roleOf(s);
      if((role==="civilian"||role==="patient")&&!s.hostile)continue;
      localBox(npc, 0.28, 1, 0.48, 0.18, 0.18, 0.92, 0x242527);
      localBox(npc, 0.28, 1, 0.26, 0.19, 0.23, 0.47, 0x794e36);
      if (s.cooldown > 0.77 + 0.08 * (i % 4))
        localBox(npc, 0.28, 1, 1, 0.17, 0.17, 0.27, 0xffca44);
    }
  }

  if(disarmed() && (cityDrivers.length || cityPedestrians.length)){
    // Nearby traffic still simulates offscreen. Draw only the camera span
    // plus a shadow margin, rather than a full circle of moving models.
    const viewX=camera.orthoRight!+8,viewZ=camera.orthoTop!*screenToGroundZ+10;
    const onScreen=(p:Point)=>Math.abs(p.x-camera.position.x)<viewX
      &&Math.abs(p.z-(camera.position.z-cameraDepth))<viewZ;
    for(const {person} of cityPedestrians)
      if(onScreen(person))drawPerson(person);
    for(const {car} of cityDrivers)
      if(onScreen(car))drawCar(car);
    for(const chunk of chunks.values()){
      if(Math.abs(chunk.x0+16-world.player.x)>49||Math.abs(chunk.z0+16-world.player.z)>49)continue;
      for(const o of chunk.objects){
        if(o.type!=="trafficLight"||o.hp<=0||dist(o,world.player)>38)continue;
        const phase=junctionPhase({x:o.x-3.83,z:o.z-6.25},world.elapsed);
        const h=elevation(o.x,o.z)+o.height;
        dynamic.box(o.x,h-(phase==="z"?.50:phase==="all-red"?.29:.07),o.z+.159,.14,.15,.043,
          phase==="z"?0x9bff86:phase==="all-red"?0xffc349:0xff5240);
      }
    }
  }
  if (!world.player.car) {
    const civilian={...world.player,type:"civilian",outfit:7,heightOffset:playerHeight()};
    drawPerson(disarmed()?civilian:world.player,false,true);
  }

  for (const z of world.zombies) {
    if (world.floor > 1 && atBuilding(z) === atBuilding(world.player)) continue;
    if (z.fallenAt !== undefined) {
      drawInfected(z,Math.min(1,Math.max(0,(world.elapsed-z.fallenAt)/.48)));
    } else if (z.hp > 0) drawPerson(z, true);
  }

  for (const car of world.cars) {
    if (dist(car, world.player) < 48) drawCar(car);
    for(const t of car.looseWheels??[])if(dist(t,world.player)<38)drawLooseWheel(t);
  }

  for (const drop of world.drops) {
    if (world.floor > 1 || dist(drop, world.player) > 36) continue;

    let y =
      elevation(drop.x, drop.z) +
      0.48 +
      Math.sin(world.elapsed * 3 + drop.x) * 0.1;

    if (drop.type === "med") {
      dynamic.box(drop.x, y, drop.z, 0.65, 0.48, 0.53, 0xeeeeea);

      dynamic.box(drop.x, y + 0.26, drop.z, 0.42, 0.05, 0.13, 0xe63838);

      dynamic.box(drop.x, y + 0.27, drop.z, 0.13, 0.05, 0.42, 0xe63838);
    } else {
      dynamic.box(drop.x, y, drop.z, 0.7, 0.43, 0.55, 0x53613a);

      dynamic.box(drop.x, y + 0.22, drop.z, 0.5, 0.08, 0.34, 0xd7ac4b);
    }
  }

  for (const p of world.particles) {
    dynamic.box(
      p.x,
      p.y + elevation(p.x, p.z),
      p.z,
      p.size,
      p.size,
      p.size,
      p.color,
    );
  }

  for (const t of world.tracers) {
    dynamic.box(
      t.x,
      t.height??(1.15 + playerHeight() + elevation(world.player.x, world.player.z)),
      t.z,
      0.073,
      0.073,
      t.length,
      0xffdd72,
      t.angle,
    );
  }

  drawRain();
  if (sky.snow > 0) {
    const player = world.player,
      base = playerHeight() + elevation(player.x, player.z);
    for (let i = 0; i < weatherParticles.length; i++) {
      const ratio = (i + 0.5) / weatherParticles.length,
        snow = ratio < sky.snow;
      if (!snow) continue;
      const p = weatherParticles[i], x = player.x + p.x, z = player.z + p.z;
      // Do not spill flakes onto lower ground along the mountain boundary.
      if (!snowAt(x, z)) continue;
      dynamic.box(
        x,
        p.y + base,
        z,
        0.105,
        0.105,
        0.105,
        0xffffff,
      );
    }
  }

  dynamic.end();
}

// Камера
