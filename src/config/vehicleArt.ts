import type {VehicleStyle} from "./offroad";
import {emptyPanels,type Panels} from "./vehiclePhysics";

export type VehicleArtInput={
  style?:VehicleStyle;color:number;hp:number;maxHp:number;
  panels?:Panels;wheelsLost?:number;mudCoat?:number;waterlog?:number;
  wreckKind?:"burned"|"flooded"|"crushed";braking?:boolean;
  wet:number;night:boolean;detailed:boolean;
};
export type Part={
  tag:string;x:number;y:number;z:number;w:number;h:number;d:number;
  color:number;round:boolean;pitch:number;roll:number;
};
type LampInput=Pick<VehicleArtInput,"hp"|"panels"|"waterlog"|"wreckKind">;
const limit=(n:number)=>Math.max(0,Math.min(1,n));
export function mixCarColor(a:number,b:number,t:number) {
  t=limit(t);
  const c=(s:number)=>Math.round((a>>s&255)*(1-t)+(b>>s&255)*t);
  return c(16)<<16|c(8)<<8|c(0);
}
export function survivingLamps(c:LampInput) {
  const panel=c.panels??emptyPanels(),working=c.hp>0&&(c.waterlog??0)<.87&&c.wreckKind!=="burned";
  // A crushed corner breaks its nearer lens first; the other can still guide
  // the driver. This same rule is used by housing art and actual spotlight.
  return {front:[working&&panel.front<=.35&&panel.left<.68,working&&panel.front<=.58&&panel.right<.68] as const,
    rear:[working&&panel.rear<=.66&&panel.left<.68,working&&panel.rear<=.43&&panel.right<.68] as const};
}
export function carNoseTail(p:Panels) {return {nose:1.99-p.front*.53,tail:1.99-p.rear*.49};}
export function carArtVariant(style:VehicleStyle|undefined,color:number) {
  const key=(Math.imul(color|0,0x45d9f3b)>>>6)&3;
  return style==="pickup"?"open-bed":style==="van"?key%2?"minibus":"cargo-van":key%2?"saloon":"estate";
}
const hash=(n:number)=>{
  let h=n|0;
  h=Math.imul(h^(h>>>16),0x7feb352d);h=Math.imul(h^(h>>>15),0x846ca68b);
  return ((h^(h>>>16))>>>0)/4294967296;
};
/** Ordered hard-edged body parts, not rounded proxy volumes. The beltline,
 * sill, hood/deck, glazing and roof form a coherent angular shell. The
 * original suspension envelope, lamps, damage, and collision dimensions stay.
 */
export function vehicleHullArt(c:VehicleArtInput):Part[] {
  const out:Part[]=[],dam=c.panels??emptyPanels(),broken=c.hp<=0;
  const wetWreck=c.wet>.1||c.wreckKind==="flooded",burned=c.wreckKind==="burned"&&!wetWreck;
  const variant=carArtVariant(c.style,c.color),van=c.style==="van",pickup=c.style==="pickup",estate=variant==="estate";
  const {nose,tail}=carNoseTail(dam);
  const attrition=limit(1-c.hp/Math.max(1,c.maxHp)),wear=limit(attrition*.7+Math.max(...Object.values(dam))*.48);
  const mud=limit(c.mudCoat??0);
  const tint=(a:number)=>c.wet>.08?mixCarColor(a,0x637980,Math.min(.5,c.wet*.2)):a;
  const paint=tint(burned?0x48443d:broken?mixCarColor(c.color,0x514b44,.40):c.color);
  const highlight=mixCarColor(paint,0xc0bda1,.17),dark=mixCarColor(paint,0x252a29,.36);
  const lower=mixCarColor(dark,0x655039,mud*.72),metal=tint(burned?0x51443b:0x9b9d91);
  const glass=tint(mixCarColor(0x314858,0x879fac,c.wet>.08?.22:.08)),glassLight=tint(0x7196a7);
  const seal=0x202c2e,black=0x202525;
  const p=(tag:string,x:number,y:number,z:number,w:number,h:number,d:number,color:number,_round=false,pitch=0,roll=0)=>{
    if(Math.min(w,h,d)>.005)out.push({tag,x,y,z,w,h,d,color,round:false,pitch,roll});
  };
  const between=(tag:string,x:number,y:number,z0:number,z1:number,w:number,h:number,col:number)=>
    p(tag,x,y,(z0+z1)/2,w,h,Math.max(.015,z1-z0),col);
  const dent=(s:number)=>s<0?dam.left:dam.right;
  const width=1.86-(dam.left+dam.right)*.12,offset=(dam.left-dam.right)*.10;
  const bottom=pickup?.70:van?.65:.59;
  const belt=pickup?1.13:van?1.13:1.04;
  const cabinStart=pickup?-.52:van?-tail+.16:estate?-1.40:-.96;
  const cabinEnd=van?.93:pickup?.73:.83;
  const center=(cabinEnd+cabinStart)/2;
  const roof=van?2.16:pickup?1.85:estate?1.71:1.63;
  const roofHeight=roof-(burned?.48:broken&&!wetWreck?.17:0);
  const frontRake=van?.34:.53,rearRake=van?.06:pickup?.12:estate?.13:.49;
  const upperFront=cabinEnd-frontRake*.47,upperRear=cabinStart+rearRake*.42;
  const top=roofHeight-.08,paneH=Math.max(.24,top-belt-.075),paneY=belt+.065+paneH/2;
  const glassW=width*.81;
  // Narrow low floor avoids covering the exposed wheels. Beltline body
  // plates meet the hood, side and deck; no visible floating pieces.
  between("chassis",offset,bottom-.15,-tail+.16,nose-.16,width*.76,.20,black);
  between("floor",offset,bottom+.08,-tail+.10,nose-.10,width*.77,.32,lower);
  const lowerTop=bottom+.30;
  for(const s of [-1,1]){
    const ds=dent(s),edge=s*(width*.5-.035)-s*ds*.14;
    p("doorSill",edge,bottom+.14,center,.14,.23,2.0,lower);
    // Angular shoulder over each axle: inner wheel cavity remains dark.
    for(const z of [-1,1]){
      const a=z*1.30,end=z>0?nose:-tail,damage=z>0?dam.front:dam.rear;
      p("wheelWell",s*(width*.40-ds*.08),bottom+.08,a,.25,.32,.72,black);
      p("wheelArch",s*(width*.47-ds*.11),bottom+.30,a,.135,.12,.87,dark);
      const length=Math.max(.09,Math.abs(end-a)-.04);
      p("fender",s*(width*.41-ds*.11),lowerTop+.08,a+z*length*.34,.28,.24,length,paint,false,z*damage*.13,s*ds*.09);
    }
    const split=pickup?cabinStart:cabinStart+.09;
    const frontDoor=cabinEnd-.19;
    between("doorPanel",edge-s*.02,(lowerTop+belt)/2,split+.04,frontDoor,.16,Math.max(.19,belt-lowerTop),paint);
    // Long straight beltline trim and rocker panel; square doors retain gaps.
    between("beltTrim",edge+s*.045,belt-.018,split+.04,frontDoor,.035,.038,dark);
    if(c.detailed&&!broken&&!burned){
      p("doorSeam",edge+s*.05,(lowerTop+belt)/2,frontDoor-.03,.025,Math.max(.15,belt-lowerTop-.03),.023,dark);
      if(!pickup)p("doorSeam",edge+s*.045,(lowerTop+belt)/2,center,.024,Math.max(.15,belt-lowerTop-.03),.023,dark);
      for(const z of pickup?[center+.13]:[center+.18,center-.38])p("doorHandle",edge+s*.07,belt-.105,z,.025,.048,.155,metal);
    }
  }
  // Upper painted body skin: full straight roof-height shoulders, filled
  // nose and rear skin, but an open pickup's bed stays a visible recess.
  const hoodBack=cabinEnd+.015,hoodDepth=Math.max(.22,nose-hoodBack-.035);
  const hoodMid=hoodBack+hoodDepth*.5;
  if(dam.front<.60&&!burned){
    p("frontBody",offset,(lowerTop+belt-.12)/2,hoodMid,width-.09,Math.max(.25,(belt-lowerTop+.07)),hoodDepth,paint);
    p("hood",offset,belt-.06-dam.front*.14,hoodMid,width-.095,.16,hoodDepth,paint,false,.035+dam.front*.13);
    if(c.detailed){
      p("hoodSeam",offset,belt+.024-dam.front*.14,hoodBack+.10,width*.87,.015,.022,dark);
      for(const x of [-1,1])p("hoodEdge",offset+x*width*.43,belt+.03-dam.front*.14,hoodMid,.045,.02,hoodDepth*.84,highlight);
    }
  }else{
    // Engine bay cutaway, folded separate panels and crushed cross member.
    p("engineBay",0,belt-.17,hoodBack+.25,width*.78,.22,hoodDepth*.72,black);
    p("engine",.10,belt-.045,hoodBack+.20,.64,.22,.46,metal);
    for(const s of [-1,1])p("foldedHood",s*.43,belt-.035+s*.10,hoodBack+.27,width*.43,.14,hoodDepth*.67,paint,false,s*.17-dam.front*.2,s*.10);
    p("crushedCrossmember",0,.65,nose-.10,width*.76,.14,.12,metal,false,0,.13);
  }
  if(pickup){
    const length=Math.max(.35,tail+cabinStart-.08),at=(-tail+cabinStart)*.5;
    p("bedFloor",0,bottom+.25,at,1.53,.14,length,lower);
    for(const s of [-1,1]){
      p("bedRail",s*(.86-dent(s)*.15),bottom+.48,at,.16,.37,length,paint);
      p("bedLip",s*(.84-dent(s)*.15),bottom+.68,at,.18,.065,length,dark);
    }
    p("tailgate",offset,bottom+.45,-tail+.10,width,.40,.16,paint,false,dam.rear*.25);
    if(c.detailed)for(let k=0;k<5;k++)p("bedRib",-.55+k*.275,bottom+.326,at,.05,.024,length*.86,metal);
  }else if(!van){
    const deckStart=cabinStart-.015,length=Math.max(.10,tail+deckStart-.05),at=(-tail+deckStart)*.5;
    p("rearBody",offset,(lowerTop+belt-.12)/2,at,width-.08,Math.max(.23,belt-lowerTop+.05),length,paint);
    p("trunk",offset,belt-.06-dam.rear*.12,at,width-.095,.16,length,paint,false,-dam.rear*.15);
    if(c.detailed)p("deckSeam",offset,belt+.025-dam.rear*.12,deckStart-.11,width*.81,.017,.024,dark);
  }else{
    p("vanRearLower",offset,(lowerTop+belt)/2,-tail+.22,width-.10,Math.max(.25,belt-lowerTop),.40,paint);
  }
  // The middle body spans between axles, under the cabin. It forms an enclosed
  // passenger compartment; broken window openings expose seats and dash.
  const cabinW=width*.88;
  between("cabinBase",offset,(lowerTop+belt)/2,cabinStart,cabinEnd,cabinW,Math.max(.21,belt-lowerTop+.04),paint);
  if(!burned){
    p("dashboard",0,belt+.04,cabinEnd-.22,width*.75,.13,.29,black);
    if(c.detailed)for(const s of [-1,1])p("seat",s*.38,belt+.17,center+.02,.31,.32,.30,0x5b5750,false,-.10);
  }
  // Individual side panes; painted pillars, lower seals, and dark upper
  // gutters make coherent square windows visible even at normal zoom.
  for(const s of [-1,1]){
    const ds=dent(s),x=s*(cabinW*.5-ds*.09),roll=s*ds*.07;
    const fx=upperFront-.03,rz=upperRear+.03;
    p("frontPillar",x,paneY,(fx+cabinEnd-.035)*.5,.10,paneH+.12,.105,paint,false,-frontRake,roll);
    p("rearPillar",x,paneY,(rz+cabinStart+.035)*.5,.10,paneH+.10,.105,paint,false,rearRake,roll);
    const glazedLo=pickup?upperRear+.075:variant==="cargo-van"?center+.06:upperRear+.055;
    const glazedHi=upperFront-.04;
    const windows=pickup||variant==="cargo-van"?1:2;
    for(let i=0;i<windows;i++){
      const lo=glazedLo+(glazedHi-glazedLo)*(i/windows)+.045;
      const hi=glazedLo+(glazedHi-glazedLo)*((i+1)/windows)-.040;
      const pos=(lo+hi)*.5,span=Math.max(.13,hi-lo);
      if(!burned&&ds<.43){
        p("sideGlassSeal",x,paneY,pos,.075,paneH+.065,span+.052,seal);
        p("sideGlass",x+s*.041,paneY,pos,.027,paneH-.012,span,glass);
        if(c.detailed)p("glassShine",x+s*.057,paneY+paneH*.26,pos,.012,.045,span*.72,glassLight);
      }else if(!burned){
        p("sideGlassRemnant",x,paneY-paneH*.30,pos-span*.27,.055,paneH*.27,span*.23,glass);
        p("sideGlassShard",x,paneY+paneH*.31,pos+span*.38,.055,paneH*.17,span*.13,0xa0b3b8);
      }
    }
    if(!pickup&&variant!=="cargo-van")p("sidePillar",x,paneY,(glazedLo+glazedHi)*.5,.10,paneH+.12,.105,paint);
    if(van&&variant==="cargo-van"){
      const l=upperRear+.04,r=center+.05;
      between("cargoSide",x,paneY,l,r,.15,paneH+.14,paint);
      if(c.detailed)p("cargoSeam",x+s*.08,paneY,l+.12,.019,paneH+.06,.022,dark);
    }
    if(!burned){
      between("windowSill",x,belt+.03,upperRear,upperFront,.11,.07,paint);
      between("rainGutter",x,top+.015,upperRear,upperFront,.11,.07,paint);
    }
    if(!broken||wetWreck||c.wreckKind==="crushed"){
      p("mirrorArm",s*(.94-ds*.13),belt+.12,cabinEnd-.14,.13,.038,.09,black);
      p("mirror",s*(1.025-ds*.22),belt+.15,cabinEnd-.14,.19,.10,.15,black);
      p("mirrorGlass",s*(1.047-ds*.22),belt+.15,cabinEnd-.224,.14,.065,.016,metal);
    }
  }
  for(const front of [true,false]){
    const damage=front?dam.front:dam.rear,sign=front?1:-1;
    const bottomZ=front?cabinEnd-.045:cabinStart+.045,upperZ=front?upperFront:upperRear;
    const z=(bottomZ+upperZ)*.5,angle=-sign*Math.atan2(Math.abs(bottomZ-upperZ),paneH);
    const span=glassW-.11,h=Math.hypot(paneH,Math.abs(bottomZ-upperZ));
    if(!burned&&damage<.48&&!(van&&variant==="cargo-van"&&!front)){
      p(front?"windshieldSeal":"rearGlassSeal",offset,paneY,z,span+.10,h+.09,.08,seal,false,angle);
      p(front?"windshield":"rearGlass",offset,paneY,z+sign*.044,span,h,.025,glass,false,angle);
      if(c.detailed){
        p("glassTopShine",offset,paneY+paneH*.30,z-sign*Math.abs(bottomZ-upperZ)*.30+sign*.061,span*.82,.05,.015,glassLight,false,angle);
        if(front)for(const s of [-1,1])p("wiper",offset+s*.28,paneY-paneH*.34,z+sign*Math.abs(bottomZ-upperZ)*.34+sign*.062,.47,.026,.025,0x293f47,false,angle,s*.11);
        if(damage>.15)p("glassCrack",.11,paneY,z+sign*.062,.023,h*.72,.019,0xb7c4c6,false,angle,.24);
      }
    }else if(!burned&&!(van&&variant==="cargo-van"&&!front)){
      for(const s of [-1,1])p("brokenGlassShard",offset+s*.58,paneY-paneH*.27,z,span*.18,h*.26,.045,0xa2b4b8,false,angle+s*.11,s*.15);
      p("brokenGlassBase",offset,paneY-paneH*.42,z,span*.68,.05,.058,glass,false,angle);
    }
  }
  // Flat painted roof, squared front/rear rim strips. The lower roof slab
  // is deliberately a touch wider than the upper, creating a stepped edge.
  const length=Math.max(.32,upperFront-upperRear),at=(upperFront+upperRear)*.5;
  if(!burned){
    p("roof",offset,roofHeight,at,cabinW+.02,.14,length+.10,paint,false,0,(dam.left-dam.right)*.08);
    p("roofCrown",offset,roofHeight+.08,at,cabinW-.12,.04,length-.04,paint,false,0,(dam.left-dam.right)*.08);
    if(c.detailed){
      for(const s of [-1,1])p("roofEdge",s*(cabinW*.5-.035),roofHeight+.039,at,.045,.025,length-.025,highlight);
      if(estate||van)for(const s of [-1,1])p("roofRail",s*width*.32,roofHeight+.15,at,.055,.10,length*.68,dark);
    }
  }else{
    for(const s of [-1,1])p("burnedRoofRail",s*width*.36,roofHeight,at,.075,.075,length*.84,metal,false,s*.09,s*.07);
    p("burnedRoofFold",0,roofHeight-.07,at-.14,width*.69,.11,.41,paint,false,-.22,.13);
  }
  if(van&&!burned){
    if(variant==="cargo-van")p("rearDoorPanel",offset,paneY,-tail+.105,cabinW,paneH+.04,.14,paint,false,dam.rear*.13);
    p("rearDoorSplit",0,paneY-.035,-tail+.018,.025,paneH+.25,.03,dark);
    p("rearDoorHandle",.14,belt+.03,-tail+.006,.22,.045,.04,metal);
  }
  const lamps=survivingLamps(c);
  // Continuous front and rear valance with a dark strip across the nose.
  p("frontValance",offset,bottom+.22,nose-.07,width-.07,.39,.18,paint,false,dam.front*.11);
  p("rearValance",offset,bottom+.22,-tail+.07,width-.07,.39,.18,paint,false,-dam.rear*.11);
  for(const s of [-1,1]){
    const ds=dent(s);
    for(const front of [true,false]){
      const i=s<0?0:1,working=front?lamps.front[i]:lamps.rear[i],z=front?nose-.012:-tail-.012,x=s*(.65-ds*.07);
      const y=bottom+.22-(front?dam.front:dam.rear)*.16;
      p(front?"headlightHousing":"tailLightHousing",x,y,z,.39,.18,.11,black);
      p(front?"headlightLens":"tailLightLens",x,y,z+(front?.07:-.07),.32,.132,.034,
        working?(front?(c.night?0xffe6a8:0xc2cbac):c.braking?0xff5b38:0xa64032):0x505751);
      if(c.detailed&&working)p(front?"headlightLens":"tailLightLens",x+s*.105,y+.024,z+(front?.091:-.091),.066,.074,.012,front?0xe0dcc3:0xdc8b39);
    }
  }
  p("frontBumper",offset,bottom-.055-dam.front*.13,nose+.015,width,.13,.15,dam.front>.4?dark:metal,false,0,dam.front*.09);
  p("rearBumper",offset,bottom-.055-dam.rear*.13,-tail-.015,width,.13,.15,dam.rear>.4?dark:metal,false,0,-dam.rear*.09);
  p("grille",offset,bottom+.22,nose+.041,.73,.19,.05,black);
  if(c.detailed){
    for(let i=0;i<3;i++)p("grilleBar",offset,bottom+.165+i*.06,nose+.071,.62,.023,.02,metal);
    for(const s of [-1,1])p("bumperGuard",s*.51,bottom-.04,nose+.10,.14,.16,.035,0x363c3b);
    p("plate",offset,bottom-.055,-tail-.104,.43,.115,.022,0xd1d2c1);
    p("plateInk",offset,bottom-.048,-tail-.12,.29,.034,.010,0x303d3b);
  }
  // Small weather/damage markings remain locked to the actual body panels.
  const key=(c.color^(c.style==="van"?0x9ca11:c.style==="pickup"?0x7b6e2:0x5d05))|0;
  for(const s of [-1,1]){
    const ds=dent(s),x=s*(width*.50-ds*.10);
    if(ds>.12&&!burned)for(let i=0;i<(c.detailed?3:2);i++){
      const r=hash(key+19*i+101*s);
      p("dentFold",x,belt-.23+i*.06,center+(r-.5)*.8,.028,.045+.022*ds,.38+r*.27,ds>.45?0x393e3d:metal,false,.028,s*ds*.08);
    }
    if(mud>.08)for(let i=0;i<(c.detailed?3:2);i++){
      const r=hash(key+313+i*87+s*73);
      p("mudStreak",x,bottom+.12+r*.12,(-tail+.42)+(nose+tail-.84)*r,.014,.08+mud*.16,.18+mud*.30,mixCarColor(lower,0x806344,.40),false,.05*(r-.5));
    }
    if(wear>.18||burned)for(let i=0;i<(c.detailed?3:2);i++){
      const r=hash(key+771+i*53+s*31),z=(r-.5)*2.1;
      p("rustChip",x,belt-.25+r*.15,z,.018,.035+wear*.08,.11+wear*.22,burned?0x6a4830:mixCarColor(0x8e5736,0x403b34,wear*.43));
    }
  }
  return out;
}
/** Static parking and roadside wrecks share the same shell as moving cars.
 * They remain chunk props, not additional cars in the save or traffic AI. */
export function staticVehicleArt(color:number,wreck:boolean,detailed:boolean):Part[]{
  const parts=vehicleHullArt({style:"sedan",color,hp:wreck?0:160,maxHp:160,wet:0,night:false,detailed,
    panels:wreck?{front:.78,rear:.33,left:.47,right:.18}:emptyPanels(),
    wreckKind:wreck?"burned":undefined,mudCoat:wreck?.34:0});
  const push=(tag:string,x:number,y:number,z:number,w:number,h:number,d:number,shade:number)=>parts.push({tag,x,y,z,w,h,d,color:shade,round:false,pitch:0,roll:0});
  for(const s of [-1,1])for(const a of [-1,1]){
    const x=s*(wreck?.90:1),z=a*1.3;
    if(wreck&&s<0&&a>0){push("hub",x,.43,z,.14,.29,.29,0x776b56);continue;}
    push("tire",x,.43,z,.37,.38,.68,0x262b29);
    for(const dy of [-1,1]){
      push("tire",x,.43+dy*.237,z,.37,.095,.55,0x262b29);
      push("tire",x,.43+dy*.309,z,.36,.065,.40,0x3a403c);
    }
    push("rim",x+s*.19,.43,z,.06,.22,.38,0x858b85);
    push("rim",x+s*.19,.43,z,.06,.38,.22,0x858b85);
  }
  return parts;
}
