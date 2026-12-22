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
/** Compact deterministic shell in local coordinates (same physical envelope
 * and axle positions as the three existing saved vehicle classes).
 * Windows are individual panes instead of an opaque cabin-sized block.
 */
export function vehicleHullArt(c:VehicleArtInput):Part[] {
  const out:Part[]=[],dam=c.panels??emptyPanels(),broken=c.hp<=0;
  const wetWreck=c.wet>.1||c.wreckKind==="flooded",burned=c.wreckKind==="burned"&&!wetWreck;
  const variant=carArtVariant(c.style,c.color),van=c.style==="van",pickup=c.style==="pickup",estate=variant==="estate";
  const {nose,tail}=carNoseTail(dam),middle=(nose-tail)*.5;
  const attrition=limit(1-c.hp/Math.max(1,c.maxHp)),wear=limit(attrition*.7+Math.max(...Object.values(dam))*.48);
  const mud=limit(c.mudCoat??0);
  const tint=(a:number)=>c.wet>.08?mixCarColor(a,0x637980,Math.min(.5,c.wet*.2)):a;
  const paint=tint(burned?0x4c4943:broken?mixCarColor(c.color,0x514b44,.48):c.color);
  const highlight=mixCarColor(paint,0xc0bda1,.17),dark=mixCarColor(paint,0x282b2c,.44);
  const lower=mixCarColor(dark,0x655039,mud*.72),metal=tint(burned?0x51443b:0x858681);
  const glass=tint(mixCarColor(0x345368,0x849eaa,c.wet>.08?.23:.09));
  const black=0x202827;
  const p=(tag:string,x:number,y:number,z:number,w:number,h:number,d:number,color:number,round=false,pitch=0,roll=0)=>{
    if(Math.min(w,h,d)>.005)out.push({tag,x,y,z,w,h,d,color,round,pitch,roll});
  };
  const dent=(s:number)=>s<0?dam.left:dam.right;
  const width=1.86-(dam.left+dam.right)*.12,offset=(dam.left-dam.right)*.10;
  const bottom=pickup?.72:van?.65:.59;
  const sideY=pickup?1.00:van?.91:.86;
  const cabinStart=pickup?-.15:van?-tail+.19:estate?-1.10:-.90;
  const cabinEnd=van?.83:pickup?.69:.66;
  const cabinLength=cabinEnd-cabinStart,center=(cabinEnd+cabinStart)/2;
  const roof=van?2.16:pickup?1.83:estate?1.68:1.59;
  const squash=burned?.48:broken&&!wetWreck?.17:0;
  const roofHeight=roof-squash;
  const paneHeight=Math.max(.31,roofHeight-sideY-.19);
  const paneY=sideY+(roofHeight-sideY)*.50;
  // Lower rails, cabin floor, doors and independently deformed fenders.
  p("chassis",offset,bottom-.18,middle,width*.84,.20,nose+tail-.13,lower,true);
  p("floor",offset,bottom+.10,middle,width,.36,nose+tail-.30,lower,true);
  const hoodBack=cabinEnd+.07;
  const hoodDepth=Math.max(.26,nose-hoodBack-.04);
  const hoodY=van?1.04:pickup?1.16:.97;
  if(dam.front<.60&&!burned) {
    p("hood",offset,hoodY-dam.front*.15,(nose+hoodBack)*.5,width-.04,.24,hoodDepth,paint,true,.07+dam.front*.13);
    p("hoodHighlight",offset,hoodY+.124-dam.front*.15,hoodBack+.10,width*.77,.022,.14,highlight,false,.07);
  }else{
    // Intruded front body, exposed dark engine bay and bent panel halves.
    p("engineBay",0,hoodY-.09,hoodBack+.25,width*.78,.24,hoodDepth*.72,black);
    p("engine",.10,hoodY+.045,hoodBack+.20,.64,.22,.46,metal,true);
    for(const s of [-1,1]) {
      p("foldedHood",s*.43,hoodY+.04+s*.10,hoodBack+.27,width*.43,.14,hoodDepth*.67,paint,true,s*.17-dam.front*.2,s*.10);
    }
    p("crushedCrossmember",0,.65,nose-.10,width*.76,.14,.12,metal,false,0,.13);
  }
  for(const s of [-1,1]){
    const ds=dent(s),edge=s*(width*.5-.035)-s*ds*.14;
    p("doorSill",edge,bottom+.15,.00,.115,.22,2.38,lower,true);
    p("doorPanel",edge-s*.045,sideY-.06,cabinEnd-.70,.14,van?.59:.45,Math.min(1.46,cabinLength),paint,true,0,s*ds*.13);
    for(const z of [-1,1]){
      const along=z*1.30;
      p("wheelArch",s*(.87-ds*.11),bottom+.27,along,.25,.19,.78,dark,true,0,s*ds*.1);
      const end=z>0?nose:-tail;
      const panel=z>0?dam.front:dam.rear;
      const depth=Math.max(.105,Math.abs(end-along)-.04);
      p("fender",s*(.82-ds*.13),bottom+.24,along+z*depth*.45,.29,.45,depth,paint,true,z*panel*.16,s*ds*.07);
    }
  }
  if(pickup){
    // Visible open cargo bed, not a closed sedan trunk.
    const length=Math.max(.40,tail+cabinStart-.06),at=(-tail+cabinStart)*.5;
    p("bedFloor",0,bottom+.24,at,1.58,.12,length,lower);
    for(const s of [-1,1]){
      p("bedRail",s*(.86-dent(s)*.15),bottom+.56,at,.16,.38,length,paint,true);
      p("bedLip",s*(.84-dent(s)*.15),bottom+.77,at,.18,.06,length,metal,true);
    }
    p("tailgate",offset,bottom+.50,-tail+.13,width,.41,.13,paint,true,dam.rear*.28);
    if(c.detailed)for(let k=0;k<5;k++)p("bedRib",-.56+k*.28,bottom+.318,at,.065,.028,length*.88,metal);
  }else if(!van){
    const deckStart=estate?cabinStart-.06:cabinStart-.04;
    const length=Math.max(.12,tail+deckStart-.09);
    p("trunk",offset,sideY+.04-dam.rear*.12,(-tail+deckStart)*.5,width*.93,.24,length,paint,true,-dam.rear*.15);
  }else{
    p("vanRearLower",offset,sideY-.02,-tail+.24,width*.94,.47,.40,paint,true);
  }
  // Seats and dashboard remain visible through damaged windows; dark openings
  // have no solid opaque pane and shards occupy only a narrow part of a frame.
  if(!burned) {
    p("dashboard",0,sideY+.06,cabinEnd-.08,width*.78,.20,.27,black,true);
    if(c.detailed)for(const s of [-1,1])p("seat",s*.40,sideY+.20,center+.02,.30,.40,.32,0x5b5750,true,-.10);
  }
  const frontFrameX=width*.43,rearFrameX=width*.43;
  for(const s of [-1,1]){
    const ds=dent(s),rx=s*(frontFrameX-ds*.08),rearX=s*(rearFrameX-ds*.11);
    p("frontPillar",rx,paneY,cabinEnd-.09,.10,paneHeight+.12,.105,paint,true,-.34,0);
    p("rearPillar",rearX,paneY,cabinStart+.08,.11,paneHeight+.12,.105,paint,true,.23,0);
    if(!pickup)p("sidePillar",s*(width*.44-ds*.08),paneY,center,.095,paneHeight+.1,.11,paint,true);
    const windows=pickup||variant==="cargo-van"?1:2;
    for(let i=0;i<windows;i++){
      const lo=windows===2?cabinStart+(i+.04)*cabinLength*.5:cabinEnd-.73;
      const hi=windows===2?cabinStart+(i+.96)*cabinLength*.5:cabinEnd-.10;
      const pos=(lo+hi)*.5,span=Math.max(.18,hi-lo-.10),x=s*(width*.434-ds*.105);
      if(!burned&&ds<.43){
        p("sideGlass",x,paneY,pos,.067,paneHeight,span,glass,false,0,-s*.10);
        if(c.detailed)p("glassShine",x+s*.038,paneY+paneHeight*.25,pos,.018,.065,span*.76,0x91a7af);
      }else if(!burned){
        p("sideGlassRemnant",x,paneY-paneHeight*.30,pos-span*.27,.055,paneHeight*.30,span*.23,glass);
        p("sideGlassShard",x,paneY+paneHeight*.31,pos+span*.38,.055,paneHeight*.17,span*.13,0xa0b3b8);
      }
    }
    if(van&&variant==="cargo-van"){
      p("cargoSide",s*(width*.45-ds*.08),paneY,cabinStart+.84,.13,paneHeight+.08,1.42,paint,true,0,s*ds*.12);
      if(c.detailed)p("cargoSeam",s*(width*.46-ds*.08),paneY,cabinStart+.10,.021,paneHeight+.11,.032,dark);
    }
    if(!broken||wetWreck||c.wreckKind==="crushed"){
      p("mirror",s*(1.025-ds*.22),paneY-.13,cabinEnd-.03,.23,.097,.18,black,true,0,s*ds*.22);
      p("mirrorGlass",s*(1.06-ds*.22),paneY-.11,cabinEnd-.11,.14,.055,.018,metal);
    }
    if(c.detailed&&!burned&&!broken){
      for(const z of pickup?[center+.14]:[center+.17,center-.54]){
        p("doorHandle",s*(width*.5-ds*.12),sideY+.025,z,.024,.044,.18,metal);
      }
    }
  }
  for(const front of [true,false]){
    const damage=front?dam.front:dam.rear,
      z=front?cabinEnd-.055:cabinStart+.055,angle=front?-.34:.23;
    const span=width*.79;
    if(!burned&&damage<.48){
      p(front?"windshield":"rearGlass",offset,paneY,z,span,paneHeight,.065,glass,false,angle);
      if(c.detailed)p("glassTopShine",offset,paneY+paneHeight*.34,z+(front?1:-1)*.06,span*.83,.045,.02,0x93abb1,false,angle);
      if(c.detailed&&damage>.15)p("glassCrack",.11,paneY,z+(front?1:-1)*.048,.025,paneHeight*.79,.025,0xb7c4c6,false,angle,.24);
    }else if(!burned){
      for(const s of [-1,1])p("brokenGlassShard",offset+s*.58,paneY-paneHeight*.24,z,span*.18,paneHeight*.28,.048,0xa2b4b8,false,angle+s*.11,s*.15);
      p("brokenGlassBase",offset,paneY-paneHeight*.42,z,span*.68,.05,.058,glass,false,angle);
    }
  }
  // Raised cabin silhouette: shorter pickup cab, long high-roof van, low
  // generic sedan/estate. A burned roof is replaced by bent rails.
  if(!burned) {
    p("roof",offset,roofHeight,center,width*.88,.17,Math.max(.32,cabinLength-.20),paint,true,0,(dam.left-dam.right)*.08);
    if(c.detailed){
      p("roofHighlight",offset,roofHeight+.073,center-.06,width*.72,.024,Math.max(.16,cabinLength-.40),highlight,true);
      if(van)for(const s of [-1,1])p("rainGutter",s*width*.42,roofHeight+.03,center,.035,.038,cabinLength*.91,metal);
      if(estate)for(const s of [-1,1])p("roofRail",s*width*.32,roofHeight+.115,center,.059,.11,cabinLength*.72,dark,true);
    }
  }else{
    for(const s of [-1,1])p("burnedRoofRail",s*width*.36,roofHeight,center,.082,.071,cabinLength*.83,metal,false,s*.09,s*.07);
    p("burnedRoofFold",.0,roofHeight-.07,center-.18,width*.69,.11,.41,paint,true,-.22,.13);
  }
  if(van&&!burned) {
    p("rearDoorSplit",0,paneY- .03,-tail+.05,.025,paneHeight+.25,.055,dark);
    p("rearDoorHandle",.14,sideY+.08,-tail+.025,.22,.055,.055,metal,true);
    if(variant==="cargo-van")p("rearDoorPanel",offset,paneY,-tail+.14,width*.89,paneHeight,.16,paint,true,dam.rear*.13);
  }
  const lamps=survivingLamps(c);
  for(const s of [-1,1]){
    const ds=dent(s);
    // Lamp housings and physical lenses, no geometric headlight beam.
    for(const front of [true,false]){
      const i=s<0?0:1,working=front?lamps.front[i]:lamps.rear[i],
        z=front?nose-.012:-tail-.012,x=s*(.65-ds*.07),
        y=bottom+.20-(front?dam.front:dam.rear)*.16;
      p(front?"headlightHousing":"tailLightHousing",x,y,z,.39,.17,.12,metal,true);
      p(front?"headlightLens":"tailLightLens",x,y,z+(front?.07:-.07),.30,.117,.034,
        working?(front?(c.night?0xffe6a8:0xb8c3c0):c.braking?0xff5b38:0xa64032):0x505751,true);
    }
  }
  p("frontBumper",offset,bottom-.06-dam.front*.13,nose+.015,width,.14,.12,dam.front>.4?dark:metal,true,0,dam.front*.09);
  p("rearBumper",offset,bottom-.06-dam.rear*.13,-tail-.015,width,.14,.12,dam.rear>.4?dark:metal,true,0,-dam.rear*.09);
  p("grille",offset,bottom+.22,nose+.040,.71,.18,.045,black);
  if(c.detailed){
    for(let i=0;i<3;i++)p("grilleBar",offset,bottom+.16+i*.06,nose+.071,.62,.025,.02,metal);
    p("plate",offset,bottom+.06,-tail-.084,.48,.12,.021,0xc9cac0);
    p("plateInk",offset,bottom+.055,-tail-.098,.29,.038,.011,0x313d3d);
  }
  // Localized scratches, corrosion and mud on existing panels, not huge
  // cubes or dynamic texture allocations; stable appearance while driving.
  const key=(c.color^(c.style==="van"?0x9ca11:c.style==="pickup"?0x7b6e2:0x5d05))|0;
  for(const s of [-1,1]){
    const ds=dent(s),x=s*(width*.50-ds*.10);
    if(ds>.12&&!burned)for(let i=0;i<(c.detailed?4:2);i++){
      const r=hash(key+19*i+101*s);
      p("dentFold",x,sideY-.17+i*.06,center+(r-.5)*.8,.028,.045+.022*ds,.38+r*.27,
        ds>.45?0x393e3d:metal,true,.028,s*ds*.08);
    }
    if(mud>.08)for(let i=0;i<(c.detailed?4:2);i++){
      const r=hash(key+313+i*87+s*73);
      p("mudStreak",x,bottom+.12+r*.12,(-tail+.42)+(nose+tail-.84)*r,.014,.08+mud*.16,.18+mud*.30,
        mixCarColor(lower,0x806344,.40),false,.05*(r-.5));
    }
    if(wear>.18||burned)for(let i=0;i<(c.detailed?4:2);i++){
      const r=hash(key+771+i*53+s*31),z=(r-.5)*2.1;
      p("rustChip",x,sideY-.18+r*.15,z,.018,.035+wear*.08,.11+wear*.22,
        burned?0x6a4830:mixCarColor(0x8e5736,0x403b34,wear*.43));
    }
  }
  return out;
}
