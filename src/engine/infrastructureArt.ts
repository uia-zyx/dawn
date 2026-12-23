import type { SurfaceFamily } from "../config/pbrSurfaces";
import { crossarmHeight,lineInsulators,poleHeight,poleWidth } from "./infrastructurePlan";
export type InfraPart={x:number;y:number;z:number;w:number;h:number;d:number;color:number;surface:SurfaceFamily;angle:number;pitch:number};
export const infraModelTypes=["infraPole","infraCell","infraRadio","infraWater","infraWindsock","infraBoard"] as const;
export type InfraModelType=typeof infraModelTypes[number];
function blend(a:number,b:number,t:number){
 const ch=(s:number)=>Math.round(((a>>>s)&255)*(1-t)+((b>>>s)&255)*t);
 return ch(16)<<16|ch(8)<<8|ch(0);
}
export function infrastructureArt(type:string,detail:boolean,x:number,z:number):InfraPart[]{
 const parts:InfraPart[]=[];
 const hash=(Math.imul(Math.floor(x),73856093)^Math.imul(Math.floor(z),19349663))>>>0;
 const age=(hash%13)/52;
 const metal=(c:number)=>blend(c,0x827263,age);
 const put=(x:number,y:number,z:number,w:number,h:number,d:number,color:number,surface:SurfaceFamily,angle=0,pitch=0)=>
  parts.push({x,y,z,w,h,d,color,surface,angle,pitch});
 const m=(x:number,y:number,z:number,w:number,h:number,d:number,c:number)=>put(x,y,z,w,h,d,metal(c),"paintedMetal");
 const line=(ax:number,ay:number,az:number,bx:number,by:number,bz:number,t:number,c:number)=>{
   const dx=bx-ax,dy=by-ay,dz=bz-az,flat=Math.hypot(dx,dz),length=Math.hypot(flat,dy);
   put((ax+bx)/2,(ay+by)/2,(az+bz)/2,t,t,length,metal(c),"metal",Math.atan2(dx,dz),-Math.atan2(dy,flat));
 };
 if(type==="infraPole"){
   put(0,.13,0,.76,.26,.76,0x848582,"concrete");
   put(0,poleHeight*.5,0,poleWidth,poleHeight,poleWidth,0x74746b,"concrete");
   m(0,crossarmHeight-.105,0,1.98,.125,.23,0x424744);
   for(const a of lineInsulators)put(a,crossarmHeight+.01,0,.14,.23,.14,0xb7af8c,"plastic");
   if(detail){
     for(const a of [-1,1])line(0,crossarmHeight-.65,0,a*.82,crossarmHeight-.17,0,.072,0x686b66);
     m(0,.65,0,.425,.17,.425,0x716c5c);
     m(0,1.59,.22,.21,.36,.038,0xa6a090);
     m(0,poleHeight-.24,0,.425,.16,.425,0x626963);
   }
 }else if(type==="infraCell"||type==="infraRadio"){
   const radio=type==="infraRadio",h=radio?15.7:12.4,color=radio?0x9b5140:0x656e71;
   put(0,.22,0,2.1,.44,2.1,0x8c8981,"concrete");
   for(const side of [-.62,.62])for(const direction of [-.62,.62])
     m(side,h*.5,direction,.12,h,.12,color);
   const steps=detail?7:4;
   for(let i=1;i<=steps;i++){
     const y=h*i/steps,previous=h*(i-1)/steps,tone=i%2?0xa2aca6:color;
     for(const s of [-.62,.62]){
       m(s,y,0,.13,.095,1.37,tone);
       m(0,y,s,1.37,.095,.13,tone);
     }
     if(i<steps)for(const s of [-.62,.62]){
       line(-.58,previous,s,.58,y,s,.08,color);
       if(detail)line(s,y,-.58,s,previous,.58,.066,color);
     }
   }
   m(0,h+.76,0,.12,1.53,.12,0x504941);
   put(0,h+1.55,0,.22,.21,.23,0xe29b6a,"glass");
   for(const s of [-1,1]){
     m(s*.96,h-.92,0,.23,1.85,.29,radio?0xb7c0b9:0xe1e1cf);
     if(radio){
       put(s*1.23,h-3,0,.31,1.13,1.17,0xe2d9bf,"paintedMetal");
       m(s*1.42,h-3,0,.15,.65,.71,0xbcbdaf);
     }
   }
   if(detail){
     m(0,.74,.56,.67,.67,.29,0x69807c);
     m(0,.74,.72,.56,.47,.035,0x87938b);
     m(0,1.03,.72,.36,.065,.04,0xc9a86e);
   }
 }else if(type==="infraWater"){
   for(const dx of [-.62,.62])for(const dz of [-.62,.62])m(dx,1.76,dz,.16,3.52,.16,0x686b5d);
   m(0,3.86,0,2.2,1.28,1.85,0x72817e);
   m(0,4.52,0,2.46,.17,2.03,0x909e91);
   m(0,3.34,0,2.42,.09,2,0x586863);
   put(0,1.65,0,.15,3.25,.17,0x7d6a53,"metal");
   if(detail){
     for(const s of [-.62,.62])line(-.56,.36,s,.56,3.20,s,.075,0x73776a);
     for(const yy of [3.51,4.15])m(0,yy,0,2.24,.088,1.91,0x556861);
     m(-.75,4.63,.24,.51,.092,.47,0xb5bcb0);
     m(.50,3.94,.945,.60,.53,.045,0x9ba5a0);
     m(.50,3.94,.976,.39,.11,.025,0x4e6a71);
   }
 }else if(type==="infraWindsock"){
   m(0,2.1,0,.13,4.2,.13,0x7d8480);
   for(let i=0;i<5;i++){
     const rim=.44-i*.066;
     put(.29+i*.28,4.16-i*.04,0,.29,rim,rim,i%2?0xa9a594:0x9b563f,"fabric");
   }
   if(detail){put(0,.12,0,.43,.24,.43,0x92928a,"concrete");m(0,4.11,0,.26,.12,.26,0x4f5655);}
 }else if(type==="infraBoard"){
   for(const dx of [-.47,.47])put(dx,.62,0,.11,1.24,.11,0x615347,"wood");
   put(0,1.35,0,1.38,.63,.11,0x665647,"wood");
   if(detail)put(0,1.35,.067,1.22,.47,.018,0xa79c7d,"wood");
   for(let i=0;i<3;i++)put(0,1.18+i*.149,.084,1.16-i*.15,.045,.018,detail?0x645b48:0xc0ad8e,"wood");
 }
 return parts;
}
