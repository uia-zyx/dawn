import { heldItemArt, heldPartPosition } from "../config/heldItemArt";
import {drawPendingTireTracks} from "./pendingTireTracks";
import {entityPixelStyle} from "../config/entityPixelArt";
import {voxelHead} from "../config/voxelPerson";
import { vehicleSurface,type SurfaceFamily } from "../config/pbrSurfaces";
import { paintSwings, seatPose } from "../systems/seat";
import { humanPose, meleePoseDuration, poseState } from "./humanPose";
import { contactRig,footContact,fromTerrain,kneeJoint,localFoot,treadOffset } from "./footRig";
import { humanLook } from "../config/humanLook";
import { stairLane } from "./stairPlan";
import { cameraDepth, screenToGroundZ } from "../config/cameraView";
import { drawRain } from "./rainVisual";
import {drawUrbanSeat} from "./cityPeopleModels";
import { cityDrivers, cityPedestrians, cityActivityActors } from "../systems/cityLife";
import { junctionPhase } from "./cityRoutes";
import { chunks } from "./world";
import { infectedLook, infectedSeed } from "../config/infectedLook";
import { scaleColor, civilianLook } from "../config/polish";
import { disarmed, scriptActor } from "../systems/episode";
import { episodeMap } from "./episodeLayout";
import {suspensionAt} from "./vehicleSupport";
import {sprungChassis,vehicleRenderPose} from "./vehiclePresentation";
import {attachedWheel,chassisLocal} from "../config/suspension";
import {vehicleHullArt,mixCarColor} from "../config/vehicleArt";
import { emptyPanels, lostWheelCount } from "../config/vehiclePhysics";
import { waterDepth } from "./river";
import { atBuilding } from "./region";
import { roleOf, survivorFloor, survivorHeight } from "../systems/survivors";
import { renderLure } from "../systems/lure";
import { playerHeight,storey } from "./stairs";

import { buildings } from "./buildings";
import { elevation } from "../engine/region";
import { drawZones } from "../systems/anomalies";
import { drawTrailCamps, isCampSeated } from "../systems/encounterCamps";
import { drawAnimals } from "./animalModels";
import { paintSeated } from "./campPeople";
import { drawFires } from "../systems/camp";
import { swimming } from "./river";
import { bodyVolumes, skinVolumes, camera, dynamic, lowPower } from "../engine/render";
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
  skinSurface = false,
  surface?:SurfaceFamily,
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
  const batch=skinSurface&&rounded&&skinVolumes.count<skinVolumes.capacity
    ?skinVolumes:rounded&&bodyVolumes.count<bodyVolumes.capacity?bodyVolumes:dynamic;
  const heightScale=!articulated && entity === world.player && world.crouching ? .68 : 1;
  batch.box(
    entity.x + (lx * c + lz * s) * scale,
    base + y * scale * heightScale,
    entity.z + (-lx * s + lz * c) * scale,
    w * scale,
    h * scale * heightScale,
    d * scale,
    color,
    a,pitch,roll,surface,entityPixelStyle(entity),
  );
}

/** Hard-edged chamfered voxel volumes close up; tiny markings and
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
  const b=(x:number,y:number,z:number,w:number,h:number,d:number,col:number,skinSurface=false)=>{
    const y0=y*v.height, z0=z+(y>.75 ? .045+v.reach*.10 : 0), h0=h*v.height;
    localBox(e,x*v.build+lilt*y,
      Math.max(.045,(h0*cosine+d*sine)*.49,.025+y0*cosine-z0*sine+.15*sine+rise),
      z0*cosine+y0*sine,
      w*v.build,h0*cosine+d*sine,d*cosine+h0*sine,col,1,
      Math.min(w,h,d)>.075&&near,0,0,false,skinSurface,"fabric");
  };
  if(world.state!=="film"&&!fall)localBox(e,0,.045,.02,.72,.027,.58,0x3e4638);
  const skin=(e.flash??0)>.02?0xeed2bd:v.skin;
  for(const s of [-1,1]){
    const pace=s*stride+(s===v.side ? stride*.20 : 0);
    b(s*.145,.355,pace,.224,.59,.245,v.pants);
    b(s*.145,.105,pace+.050,.244,.18,.346,v.boot);
    if(detail&&v.wear>.22&&s===v.side)b(s*.16,.28,pace+.153,.12,.082,.021,v.marks);
  }
  const short=v.outfit==="denim"||v.outfit==="hoodie"||v.outfit==="plaid";
  b(0,.75,0,.47,.23,.337,scaleColor(v.coat,.86));
  b(0,short?1.00:.92,0,.57,short?.55:.70,.354,v.coat);
  b(0,1.30,.025,.225,.205,.23,skin,true);
  if(detail){
    const seam=v.outfit==="mechanic"||v.outfit==="roadwork" ? v.marks : scaleColor(v.coat,.79);
    b(0,1.02,.179,.059,.43,.018,seam);
    b(0,1.23,.182,.20,.11,.022,v.shirt);
    if(v.outfit==="office"){
      b(.006,1.104,.189,.052,.223,.022,v.marks);
      b(.203,1.092,.185,.120,.108,.028,scaleColor(v.coat,1.15));
    }else if(v.outfit==="medic"||v.outfit==="mechanic"){
      b(-.185,1.13,.185,.158,.083,.027,v.marks);
      b(.18,.93,.188,.151,.117,.035,scaleColor(v.coat,1.10));
    }else if(v.outfit==="roadwork"){
      b(0,.935,.188,.61,.077,.022,v.marks);
      b(v.side*.222,1.125,.184,.114,.28,.028,v.marks);
    }else{
      b(v.side*.218,1.056,.185,.105,.22,.022,seam);
      if(v.outfit==="plaid"){
        b(0,.94,.184,.60,.048,.022,v.marks);
        b(0,1.143,.185,.59,.035,.021,v.marks);
      }
    }
    // Frayed asymmetrical hem and a sleeve cuff, no visible wounds.
    if(v.wear>.36){
      b(-v.side*.234,short?.69:.56,.187,.135,.064,.070,scaleColor(v.coat,.81));
      b(v.side*.175,short?.80:.68,.184,.129,.072,.020,v.marks);
    }
  }
  const swing=Math.sin(phase+.54)*.10;
  for(const s of [-1,1]){
    const forward=v.reach*(s===v.side?1:.53)+s*swing;
    const armY=s===v.side?1.014:.893;
    b(s*.357,armY,forward*.55,.176,.324,.29,v.coat);
    b(s*.369,armY-.089,forward+.090,.155,.223,.246,s===v.side&&v.wear>.55?skin:v.coat,s===v.side&&v.wear>.55);
    b(s*.374,armY-.124,forward+.232,.128,.145,.154,skin,true);
  }
  // The infected reuse the same authored human head rig, with pale colour,
  // asymmetrical hair, torn clothes and distinct head pitch.
  for(const p of voxelHead({skin,hair:v.hair,face:1.04,cut:v.cut,
    cap:v.cut===5?v.coat:undefined,infected:true,wear:v.wear},detail))
    b(v.side*.024+p.x,1.565+p.y,.040+p.z,p.w,p.h,p.d,p.color,p.skin);

}

type Joint={x:number;y:number;z:number};
const joint=(x:number,y:number,z:number):Joint=>({x,y,z});
const blendJoint=(a:Joint,b:Joint,t:number)=>joint(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t,a.z+(b.z-a.z)*t);

export type FilmGesture={walk?:number;gesture?:number;lean?:number;nod?:number;clipboard?:boolean};
export function drawPerson(e: Person & {heightOffset?:number;headwear?:number;visualCoat?:number;filmGesture?:FilmGesture}, zombie = false, player=e===world.player) {
  if(zombie)return drawInfected(e);
  const seat=player?seatPose():undefined;
  if(seat)e={...e,x:seat.x,z:seat.z,angle:seat.angle,
    heightOffset:seat.y-.72-elevation(seat.x,seat.z)};
  const civilian=e.type==="civilian", film=world.state==="film";
  const outfit=civilianLook(e.outfit??0),look=humanLook(civilian?(e.outfit??0):6,!civilian);
  const skin=look.skin, shirt=e.visualCoat??(civilian?outfit.coat:0x70683b), pants=look.pants, boot=look.boots;
  const a=player?poseState(world.player):undefined;
  const near=film||Math.abs(e.x-world.player.x)+Math.abs(e.z-world.player.z)<(lowPower?18:29);
  const weapon=weapons[world.currentWeapon];
  const elapsed=film?e.step/9:world.elapsed;
  const performance=film?e.filmGesture:undefined;
  const meleeAge=elapsed-(a?.meleeAt??-1e6);
  const hurtAge=elapsed-(a?.hurtAt??-1e6);
  const pose=humanPose({time:elapsed+(player?0:(e.outfit??0)*.39), phase:a?.phase??e.step,
    move:a?.move??performance?.walk??(e.moving?1:0),run:a?.run??0,
    low:a?.low??0,swim:a?.swim??0,strafe:a?.strafe??0,forward:a?.forward??1,
    aim:!civilian?(player?a?.aim??0:.68):0,
    reload:player&&world.reloadTime>0?1-world.reloadTime/weapon.reload:0,
    melee:player&&meleeAge>=0&&meleeAge<meleePoseDuration?meleeAge/meleePoseDuration:0,
    hit:player?(hurtAge>=0?Math.max(0,1-hurtAge/.43):0):(e.flash??0)*4,
    recoil:player?world.flash/.095:0,health:e.hp});
  const contact=player&&!seat&&!film&&pose.guard<.35
    ? contactRig(world.player,e.x,e.z,e.angle,world.elapsed,(a?.aim??0)>.35||world.flash>0)
    :undefined;
  if(contact)e={...e,heightOffset:playerHeight(),angle:contact.rig.yaw};
  const baseGround=contact?elevation(e.x,e.z):0;
  const indoor=contact?atBuilding(e):undefined;
  const lift=playerHeight();
  const flight=indoor&&world.lift ? Math.floor(lift/storey)+1 : 0;
  const support=(p:{x:number;z:number})=>{
    if(indoor){
      // A landing uses the flat slab; a tread under each boot can be
      // different from the one under the player origin.
      const dz=p.z-indoor.z;
      if(flight&&Math.abs(p.x-indoor.x-stairLane(flight))<.73&&dz>=0&&dz<4)
        return treadOffset(flight,dz,storey)-lift;
      if(flight&&(dz<0||dz>=4)){
        const high=(flight%2===1)===(dz<0);
        return (flight-1+Number(high))*storey-lift;
      }
      return 0;
    }
    return Math.max(-.27,Math.min(.29,elevation(p.x,p.z)-baseGround));
  };
  const put=(p:Joint,w:number,h:number,d:number,col:number,pitch=0,roll=0,skinSurface=false,surface:SurfaceFamily="fabric")=>
    localBox(e,p.x,p.y,p.z,w,h,d,col,1,near&&Math.min(w,h,d)>.068,pitch,roll,true,skinSurface,surface);
  const rotate=(p:Joint,pitch:number,center:Joint)=>{
    const y=p.y-center.y,z=p.z-center.z,c=Math.cos(pitch),s=Math.sin(pitch);
    return joint(p.x,center.y+y*c-z*s,center.z+y*s+z*c);
  };
  const lean=pose.lean+(performance?.lean??0);
  const chest=(x:number,y:number,z:number)=>{
    const p=rotate(joint(x,y,z),seat ? -.08+seat.swing*.38 : lean,joint(0,.71,0));
    return seat?joint(p.x,p.y+pose.bob*.35,p.z):joint(p.x+pose.sway,p.y+pose.bob-pose.drop,p.z);
  };
  const b=(x:number,y:number,z:number,w:number,h:number,d:number,col:number,skinSurface=false)=>
    put(chest(x,y,z),w,h,d,col,seat?-.08+seat.swing*.38:lean,0,skinSurface);
  const bone=(a:Joint,b:Joint,w:number,d:number,col:number)=>{
    if(a.y>b.y)[a,b]=[b,a];
    const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z,length=Math.hypot(x,y,z);
    if(length<.012)return;
    put(blendJoint(a,b,.5),w,length+.065,d,col,Math.asin(z/length),Math.atan2(-x,y));
  };

  if(!film&&!seat&&pose.guard<.45&&!world.shadows)
    localBody(e,0,.018,.02,.57,.023,.46,0x3c4536);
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
    const f=pose.leg(s),hip=chest(s*.133*look.build,.76,-.028);
    let ankle=seat?joint(s*.18,.29+Math.max(0,seat.swing)*.22,.47+seat.swing*.32):
      joint(f.x*.88,f.y,f.z);
    let shoePitch=seat?seat.swing*.75:-.30*(f.y-.11);
    if(contact){
      const worldHip=localFoot(e,e.angle,hip);
      const wanted=localFoot(e,e.angle,ankle);
      const old=contact.rig.feet.get(s);
      // A very large turn in place can take one small pivot step instead of
      // crossing both locked legs. The trailing foot remains weighted.
      const turnStep=old&&Math.hypot(wanted.x-old.x,wanted.z-old.z)>.30&&
        (a?.move??0)<.1&&s===Math.sign((a?.strafe??0)||1);
      const swing=f.y>.126||!!turnStep;
      const foot=footContact(old,wanted,worldHip,swing,contact.dt);
      contact.rig.feet.set(s,foot);
      const local=fromTerrain(e,e.angle,foot);
      ankle=joint(local.x,.11+Math.max(turnStep?.035:0,f.y-.11)+support(foot),local.z);
      if(!indoor&&!swing){
        const toe=localFoot(e,e.angle,{x:local.x,z:local.z+.17});
        const heel=localFoot(e,e.angle,{x:local.x,z:local.z-.12});
        shoePitch=-Math.max(-.30,Math.min(.30,Math.atan2(support(toe)-support(heel),.29)));
      }else if(indoor&&!swing)shoePitch=0;
    }
    const knee=seat?joint(s*.17,.65,.42+seat.swing*.19):
      kneeJoint(hip,ankle,{x:s*.13,y:0,z:1},.377,.355);
    if(near){
      bone(hip,knee,.212*look.build,.211,pants);
      bone(knee,ankle,.178*look.build,.183,scaleColor(pants,.94));
    }else bone(hip,ankle,.22,.215,pants);
    put(joint(ankle.x,ankle.y,ankle.z+.045),.229,.177,.337,boot,shoePitch);
    if(near){
      put(joint(ankle.x,ankle.y-.065,ankle.z+.063),.234,.048,.341,scaleColor(boot,.72),shoePitch);
      put(joint(ankle.x,ankle.y+.036,ankle.z+.118),.176,.041,.122,scaleColor(boot,1.20),shoePitch);
    }
  }

  // Tailored, distinct cubic torso/waist. All pieces share the moving chest
  // rig rather than floating in world space while walking, sitting or aiming.
  const bodyW=.551*look.build;
  b(0,.78,0,.452*look.build,.185,.326,scaleColor(shirt,.90));
  b(0,1.047,0,bodyW,.421,.345,shirt);
  b(0,1.27,.018,.172,.158,.171,skin,true);
  b(0,.815,.001,.465*look.build,.046,.348,scaleColor(pants,.84));
  if(near){
    b(0,1.221,.177,.225,.043,.029,scaleColor(shirt,.72));
    b(look.build*.171,.96,.177,.119,.078,.028,scaleColor(shirt,.85));
    b(look.build*.171,1.006,.189,.119,.025,.026,scaleColor(shirt,1.12));
  }
  const cap=e.headwear??(!civilian?0x455842:look.haircut===5?outfit.cap:undefined);
  for(const p of voxelHead({skin,hair:look.hair,cut:look.haircut,face:look.face,cap,
    beard:look.beard,hero:!civilian},near))
    if(performance?.nod){
      const h=rotate(joint(p.x,1.538+p.y,p.z),performance.nod,joint(0,1.30,0));
      put(chest(h.x,h.y,h.z),p.w,p.h,p.d,p.color,lean+performance.nod,0,p.skin);
    }else b(p.x,1.538+p.y,p.z,p.w,p.h,p.d,p.color,p.skin);
  if(civilian){
    if(look.style==="coat"){
      b(0,.77,0,.529*look.build,.41,.362,shirt);
      if(near)b(0,.997,.184,.043,.47,.03,scaleColor(shirt,.70));
    }else if(look.style==="hoodie"){
      b(0,1.286,-.122,.41,.24,.31,scaleColor(shirt,.86));
      if(near)b(0,.963,.18,.31,.149,.062,scaleColor(shirt,.85));
    }else if(look.style==="workwear"){
      b(0,1.042,.18,.568,.072,.038,0xa58456);
      if(near)b(.193,1.13,.18,.111,.094,.035,0x504b3b);
    }else if(look.style==="shirt"){
      if(near){
        b(-.149,1.15,.179,.16,.12,.037,scaleColor(shirt,.89));
        b(.038,1.178,.182,.064,.17,.028,0xb7a58d);
      }
    }else if(look.style==="knit"){
      if(near)for(const y of [.91,1.02,1.14])
        b(0,y,.179,.548,.046,.032,scaleColor(shirt,y===1.02?.84:1.13));
    }else if(near){
      b(0,1.126,.182,.047,.269,.028,scaleColor(shirt,.78));
      b(.164,1.047,.182,.155,.13,.042,scaleColor(shirt,1.21));
    }
    if(look.bag)b(0,1,-.265,.46,.49,.21,outfit.gear);
  }else{
    b(0,.994,.184,.415,.410,.083,0x46523d);
    b(0,.978,-.271,.482,.552,.245,0x66523a);
    b(0,1.238,-.281,.49,.108,.258,0x806344);
    b(0,.909,-.411,.327,.233,.070,0x917247);
    if(near){
      for(const sign of [-1,1]){
        b(sign*.189,1.106,-.406,.042,.25,.034,0x51412e);
        b(sign*.18,.86,-.437,.067,.053,.025,0xbeaa75);
        b(sign*.175,1.084,.238,.052,.255,.041,0x303a2e);
        b(sign*.145,.873,.239,.137,.138,.058,0x696b46);
        b(sign*.145,.946,.244,.137,.036,.065,0x81906a);
      }
      b(0,1.13,-.421,.27,.052,.034,0x7d694a);
    }
    b(.302,1.14,.026,.097,.117,.180,0xb15c2e);
    for(const s of [-1,1])
      b(s*.218,.78,.207,.128,.14,.10,0x74623d);
  }

  const raised=pose.gunAim, kick=pose.recoil;
  const melee=pose.strike+pose.windup*.45;
  const grip=joint(.23-.08*pose.loading-.42*melee,.98+.16*raised-.18*pose.loading+.10*kick-.14*melee,
    .40+.18*raised-.20*pose.loading-.19*kick-.16*melee);
  const long=world.currentWeapon===0?.55:1.04;
  const gunPitch=.35-.42*raised+.58*pose.loading-.34*kick+.48*melee;
  const mount=(x:number,y:number,z:number)=>{const p=heldPartPosition({x,y,z},grip,gunPitch);return chest(p.x,p.y,p.z);};
  const held=!seat&&!civilian&&pose.guard<.47;
  for(const s of [-1,1]){
    const shoulder=chest(s*.282*look.build,1.192,.02);
    const counter=-pose.gait*s*pose.amplitude;
    let hand=chest(s*.371*look.build,.64+Math.abs(counter)*.55,counter+.07);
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
    if(performance?.clipboard&&!seat){
      const g=performance.gesture??0;
      hand=s<0?blendJoint(hand,chest(-.24,.99,.34),1):
        blendJoint(hand,chest(.24,1.03+g*.14,.38+g*.30),1);
    }
    if(seat)hand=seat.kind==="swing"
      ?chest(s*.34,1.14,.20):chest(s*.22,.79,.34);
    const elbow=blendJoint(shoulder,hand,.55);
    elbow.x+=s*.10;elbow.y-=.13;
    if(near){bone(shoulder,elbow,.177,.179,shirt);bone(elbow,hand,.142,.155,scaleColor(shirt,.93));}
    else bone(shoulder,hand,.18,.21,shirt);
    put(hand,.126,.133,.139,skin,pose.lean,0,true);
  }

  if(performance?.clipboard){
    b(-.185,1.08,.365,.255,.32,.045,0x806344);
    b(-.185,1.08,.392,.216,.269,.012,0xe5dcc4);
    b(-.185,1.207,.407,.115,.038,.014,0x808784);
    for(let i=0;i<4;i++)b(-.185,1.135-i*.046,.402,.145+(i%2)*.02,.010,.009,0x8c8270);
  }
  if(held){
    for(const part of heldItemArt(world.currentWeapon,near&&!lowPower))
      put(mount(part.x,part.y,part.z),part.w,part.h,part.d,part.color,
        pose.lean+gunPitch+(part.pitch??0),part.roll??0,false,part.surface);
    if(pose.loading>.13&&world.currentWeapon<4)
      put(mount(-.03-.11*pose.magazine,-.124-.27*pose.magazine,.13-.13*pose.magazine),
        .12,.23,.147,0x444843,pose.lean+gunPitch,0,false,"paintedMetal");
    // Retain the existing cosmetic action flash. The audiovisual system
    // owns the larger transient effects; no gameplay stats change here.
    if(kick>.17&&world.currentWeapon<4)
      put(mount(0,0,long*.90),.18+kick*.15,.15+kick*.16,.23+kick*.10,0xffdb77,
        pose.lean+gunPitch,0,false,"paintedMetal");
  }
}

const vehicleHullCache=new WeakMap<Car,{key:string;parts:ReturnType<typeof vehicleHullArt>}>();
function cachedVehicleHull(car:Car,wet:number,night:boolean,detailed:boolean){
  const d=car.panels??emptyPanels(),mud=Math.round((car.mudCoat??0)*20)/20,
    wetness=Math.round(wet*20)/20,damage=Math.round((1-car.hp/Math.max(1,car.maxHp))*20);
  const key=[car.style,car.color,damage,Number(car.hp<=0),d.front,d.rear,d.left,d.right,mud,wetness,
    Number((car.waterlog??0)>=.87),car.wreckKind,+!!car.braking,+night,+detailed].join(":");
  let a=vehicleHullCache.get(car);
  if(!a||a.key!==key){
    a={key,parts:vehicleHullArt({...car,mudCoat:mud,wet:wetness,night,detailed})};
    vehicleHullCache.set(car,a);
  }
  return a.parts;
}
export function drawCar(physical:Car) {
  const car=vehicleRenderPose(physical);
  const damage=car.panels??emptyPanels(),wet=waterDepth(car);
  const missing=car.wheelsLost??0;
  const lift=-Math.min(1.9,wet*.76)-Math.min(.37,(car.bog?.sink??0)*.37)-.035*lostWheelCount(missing);
  // A parked or driven hull is supported by four independent wheel contacts,
  // not the elevation beneath its center. Film cars use their staged plane.
  const support=world.state==="film"?{base:0,supports:[0,0,0,0],average:0,roll:0,pitch:0}:suspensionAt(car);
  const fit=sprungChassis(physical,car,{
    y:support.base+lift+support.average,
    roll:support.roll+(Number(!!(missing&3))-Number(!!(missing&12)))*.07,
    pitch:support.pitch-(Number(!!(missing&5))-Number(!!(missing&10)))*.06,
  });
  car.heightOffset=fit.y-support.base;
  const {roll,pitch}=fit;
  const tint=(paint:number)=>wet>.08?mixCarColor(paint,0x597379,Math.min(.55,wet*.24)):paint;
  const sideDent=(x:number)=>x<0?damage.left:damage.right;
  const mud=car.mudCoat??0;
  const rubber=(paint:number)=>mixCarColor(paint,0x5c4733,mud*.72);
  const detailDistance=dist(car,world.player);
  const detailed=!lowPower&&detailDistance<17;

  const b=(x:number,y:number,z:number,w:number,h:number,d:number,col:number,
    _round=false,partPitch=0,partRoll=0,surface?:SurfaceFamily)=>{
    const p=chassisLocal(x,y,z,pitch,roll);
    localBox(car,p.x,p.y,p.z,w,h,d,col,1,false,pitch+partPitch,roll+partRoll,true,false,surface);
  };
  // No opaque road-sized fake shadow; the real shadow map supplies contact.
  for(const part of cachedVehicleHull(physical,wet,world.dayTime<6||world.dayTime>18.6,detailed)){
    b(part.x,part.y,part.z,part.w,part.h,part.d,part.color,part.round,part.pitch,part.roll,vehicleSurface(part.tag));
  }

  // Колёса

  for (let x of [-1, 1]) {
    for (let z of [-1.3, 1.3]) {
      const slot=(x>0?2:0)+(z>0?1:0);
      if(missing&(1<<slot)){
        // The tire is gone; expose brake hub, bent arm and axle, not a ghost wheel.
        b(x*.86,.40,z,.30,.09,.11,tint(0x6a6356),false,0,x*.20);
        b(x*.99,.43,z,.13,.32,.32,tint(0x83796b),true);
        b(x*1.07,.43,z,.09,.11,.11,tint(0xb9a894),true);
        continue;
      }
      const dent=sideDent(x), staged=world.state==="film";
      const hub=attachedWheel(car,fit,x,z,dent,staged?()=>0:elevation,lift);
      const wheel = {
        x:hub.x,z:hub.z,
        angle:car.angle+(z>0?(car.steer??0):0)+dent*x*.34,
        heightOffset:staged?0:hub.y-hub.ground,
        vehicleVisual:true,
      };
      // The inner axle and compressed/drooping spring visibly join the hub
      // to the chassis. Missing-wheel bits alone activate exposed damage art.
      const axle={...wheel,angle:car.angle};
      // Both pivots use the already resolved hub's world height; avoid
      // redundant terrain queries for the tire and strut's individual boxes.
      elevations.set(wheel,staged?0:hub.y);
      elevations.set(axle,staged?0:hub.y);
      const tireY=staged?hub.y:0;
      localBox(axle,-x*.18,tireY-hub.travel*.5,0,.24,
        Math.abs(hub.travel)+.13,.14,tint(0x454947),1,false,0,0,true,false,"metal");
      drawVoxelTire(wheel,tireY,x,rubber(0x262b29),rubber(0x3a403c),rubber(0x858b85),detailed,car.wheel??0);

    }
  }
}

/** Stepped octagonal tire made of rectilinear slabs. Tread shape remains
 * angular, rather than a ring of rounded beads; only inset hub details spin. */
function drawVoxelTire(wheel:Point & {angle?:number},y:number, side:number,tire:number,tread:number,hub:number,detailed:boolean,spin:number){
  const box=(x:number,dy:number,z:number,w:number,h:number,d:number,col:number,surface:SurfaceFamily,pitch=0)=>
    localBox(wheel,x,y+dy,z,w,h,d,col,1,false,pitch,0,true,false,surface);
  box(0,0,0,.37,.38,.68,tire,"rubber");
  for(const s of [-1,1]){
    box(0,s*.237,0,.37,.095,.55,tire,"rubber");
    box(0,s*.309,0,.36,.065,.40,tread,"rubber");
  }
  // Inset rim reads as a blocky metal octagon rather than a second tire.
  box(side*.189,0,0,.05,.22,.38,hub,"metal");
  box(side*.190,0,0,.05,.38,.22,hub,"metal");
  box(side*.22,0,0,.025,.13,.13,0xb9bdb2,"metal");
  if(detailed)for(let j=0;j<4;j++){
    const a=spin+j*Math.PI/2;
    box(side*.235,.108*Math.cos(a),.108*Math.sin(a),.018,.046,.039,0x3c4544,"metal",a);
  }
}
function drawLooseWheel(t:NonNullable<Car["looseWheels"]>[number]){
  const wet=waterDepth(t);
  const wheel={...t,heightOffset:t.height-.35-Math.min(1.7,wet*.70),vehicleVisual:true};
  drawVoxelTire(wheel,.35,1,0x262b29,0x3a403c,wet>.12?0x4f6166:0x858b85,!lowPower,t.spin);
}

export function renderModels() {
  elevations=new WeakMap();
  dynamic.begin();
  const viewX=camera.orthoRight!+9,viewZ=camera.orthoTop!*screenToGroundZ+12;
  const onScreen=(p:Point,margin=0)=>Math.abs(p.x-camera.position.x)<viewX+margin
    &&Math.abs(p.z-(camera.position.z-cameraDepth))<viewZ+margin;
  drawPendingTireTracks(dynamic);
  buildings();
  if(world.episode&&world.episode.step>=2&&episodeMap)for(const p of episodeMap.props){
    if(p.type!=="storyTentTop"||dist(world.player,p)>35)continue;
    if(Math.abs(world.player.x-p.x)<p.w*.5+1&&Math.abs(world.player.z-p.z)<p.d*.5+1)continue;
    const h=elevation(p.x,p.z);
    for(let i=0;i<=7;i++)dynamic.box(p.x,h+p.h+i*.13,p.z,p.w-i*.68,.17,p.d+.50,
      p.color+(i%2?0x030403:0),0,0,0,"fabric");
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
      if (dist(s, world.player) > 35||!onScreen(s,3)) continue;
      const house=atBuilding(s), floor=survivorFloor(s);
      if(house&&house===activeHouse){
        if(!s.stair&&floor!==world.floor)continue;
        if(s.stair&&Math.abs(s.stair.lower-world.floor)>1)continue;
      } else if(floor!==1||s.stair)continue;
      const i = s.id, patient=scriptActor(i), medic=patient?.name==="Нина",
        npc = { ...s, type: "civilian", outfit: medic?2:i, heightOffset:survivorHeight(s),
          ...(medic?{headwear:0xc3b89f,visualCoat:0xc9c5ac}:{}) };
      if (s.hp <= 0) {
        localBody(npc, 0, 0.24, 0, 0.72, 0.44, 1.52, 0x35454d);
        localBody(npc, 0, 0.27, 0.87, 0.5, 0.5, 0.5, 0xd3986b);
        localBox(npc, 0, 0.52, 0, 0.52, 0.06, 0.14, 0xed4638);
        localBox(npc, 0, 0.53, 0, 0.14, 0.06, 0.52, 0xed4638);
        continue;
      }
      if(patient?.patient&&dist(s,patient)<.55&&!s.moving){
        const skin=humanLook(i).skin, breath=Math.sin(world.elapsed*1.9+i)*.012;
        localBox(npc,0,.88,-.65,.66,.12,.53,0xd4d7ba);
        localBox(npc,0,1.025,-.67,.43,.32,.44,skin,1,true,0,0,true,true,"fabric");
        localBox(npc,0,1.18,-.82,.44,.022,.14,humanLook(i).hair);
        for(const a of [-1,1]){
          localBox(npc,a*.10,1.188,-.64,.065,.016,.034,0x493d31);
          localBox(npc,a*.35,1.021+breath,-.18,.15,.13,.30,skin,1,true,0,0,true,true,"fabric");
        }
        localBody(npc,0,1.031+breath,.28,.84,.21,1.22,0x949e81);
        localBox(npc,0,1.146+breath,-.21,.81,.032,.18,0xb3bfa8);
        continue;
      }
      if(isCampSeated(s)){paintSeated(s,localBody,localBox);continue;}
      drawPerson(npc);
      const role=roleOf(s);
      if(role==="guard"||s.hostile||s.follow)
        localBody(npc,.218,1.14,.201,.169,.138,.093,s.hostile?0xa4352a:s.follow?0x51965b:0xc28448);
      if((role==="civilian"||role==="patient")&&!s.hostile)continue;
      localBox(npc, 0.28, 1, 0.48, 0.18, 0.18, 0.92, 0x242527);
      localBox(npc, 0.28, 1, 0.26, 0.19, 0.23, 0.47, 0x794e36);
      if (s.cooldown > 0.77 + 0.08 * (i % 4))
        localBox(npc, 0.28, 1, 1, 0.17, 0.17, 0.27, 0xffca44);
    }
  }

  if(disarmed() && (cityDrivers.length || cityPedestrians.length || cityActivityActors.length)){
    // Nearby traffic still simulates offscreen. Draw only the camera span
    // plus a shadow margin, rather than a full circle of moving models.

    for(const {person} of cityPedestrians)
      if(onScreen(person))drawPerson(person);
    for(const {person,seated} of cityActivityActors)
      if(onScreen(person)){if(seated)drawUrbanSeat(person,localBody);else drawPerson(person);}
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
    if(!onScreen(z,3))continue;
    if (world.floor > 1 && atBuilding(z) === atBuilding(world.player)) continue;
    if (z.fallenAt !== undefined) {
      drawInfected(z,Math.min(1,Math.max(0,(world.elapsed-z.fallenAt)/.48)));
    } else if (z.hp > 0) drawPerson(z, true);
  }

  for (const car of world.cars) {
    if (car===world.player.car||dist(car,world.player)<48&&onScreen(car,4)) drawCar(car);
    for(const t of car.looseWheels??[])if(dist(t,world.player)<38&&onScreen(t,2))drawLooseWheel(t);
  }

  for (const drop of world.drops) {
    if (world.floor > 1 || dist(drop, world.player) > 36||!onScreen(drop,1)) continue;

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
    if(!onScreen(p,2))continue;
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
      t.pitch??0,
    );
  }

  drawRain();
  if (sky.snow > 0) {
    const player = world.player,
      base = playerHeight() + elevation(player.x, player.z);
    const count=Math.max(0,Math.min(weatherParticles.length,Math.ceil(sky.snow*weatherParticles.length-.5)));
    for (let i = 0; i < count; i++) {
      const p = weatherParticles[i], x = player.x + p.x, z = player.z + p.z;
      // Do not spill flakes onto lower ground along the mountain boundary.
      if (!onScreen({x,z},2)||!snowAt(x,z)) continue;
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
