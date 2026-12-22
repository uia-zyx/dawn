import { sample } from "./scenery";
import type { Point } from "./types";
import type { UrbanStyle } from "./urbanArchitecture";
import type { UrbanSurface } from "./region";

const kits = [
  { id:"municipal", label:"Каменные кварталы", landmark:"civicColumn", style:"municipal", accent:0x9b8366, tint:0xa99881, overgrowth:.58 },
  { id:"rail", label:"Деповский район", landmark:"railSignal", style:"brick", accent:0x987245, tint:0x9a7563, overgrowth:.74 },
  { id:"water", label:"Речной район", landmark:"waterStand", style:"panel", accent:0x557c78, tint:0x8c9d8b, overgrowth:.91 },
  { id:"garden", label:"Садовые кварталы", landmark:"gardenPergola", style:"panel", accent:0x728457, tint:0xa8a085, overgrowth:1.04 },
  { id:"industry", label:"Заводской район", landmark:"industrialFrame", style:"brick", accent:0x986346, tint:0x93786b, overgrowth:.66 },
  { id:"glass", label:"Стеклянный район", landmark:"glassPavilion", style:"glass", accent:0x617c8a, tint:0x859e9d, overgrowth:.80 },
] as const;
export type CityIdentity = {
  id:string; label:string; landmark:string; style:UrbanStyle; accent:number; tint:number; overgrowth:number; salt:number;
};
const capital:Record<string,number>={"0,0":0,"0,-1":1,"-1,0":2,"0,1":3,"1,0":5};
export function cityIdentity(seed:number,a:number,b:number):CityIdentity {
  // A distinct district address within the playable sector range, even
  // when two sample() calls yield the same appearance family.
  const bits=(a&0xffff)*65536+(b&0xffff);
  const salt=Math.imul((bits^seed)>>>0,0x9e3779b1)>>>0;
  const appearance=(salt^(salt>>>9)^(salt>>>18))>>>0;
  const kit=kits[capital[a+","+b]??appearance%kits.length];
  const depth=sample(seed+appearance,a,b,9320);
  return {...kit,salt,tint:blendTone(kit.tint,kit.accent,depth*.47),
    overgrowth:kit.overgrowth*(.87+.27*depth)};
}
export function blendTone(a:number,b:number,t:number) {
  t=Math.min(1,Math.max(0,t));
  const ch=(s:number)=>Math.round(((a>>s)&255)*(1-t)+((b>>s)&255)*t);
  return (ch(16)<<16)|(ch(8)<<8)|ch(0);
}
export function buildingDecay(seed:number,x:number,z:number,identity?:CityIdentity) {
  const base=sample(seed^(identity?.salt??0),x,z,9325);
  return Math.min(1,.27+base*.70+(identity?.overgrowth??.7)*.09);
}
export function reclaimCity(seed:number,id:CityIdentity,t:{edge:number;street:number;road:number;surface?:UrbanSurface},x:number,z:number) {
  if(t.edge<1.6||t.road<2.8||!t.surface||t.surface==="crossing"||t.surface==="park")return 0;
  // Preserve the main drive lane. Edge tufts along gutters are narrower
  // than the roots spreading across quiet courtyards and broken pavers.
  const curb=t.street<=6.45&&t.street>=2.8;
  const courtyard=t.surface==="courtyard"||t.surface==="plaza"||t.surface==="promenade";
  const path=t.surface==="parkPath";
  if(!curb&&!courtyard&&!path)return 0;
  const ix=Math.floor(x/5.5),iz=Math.floor(z/5.5);
  const local=(u:number,v:number)=>sample(seed^id.salt,u,v,9328);
  const fx=x/5.5-ix,fz=z/5.5-iz;
  const a=local(ix,iz)*(1-fx)+local(ix+1,iz)*fx,b=local(ix,iz+1)*(1-fx)+local(ix+1,iz+1)*fx;
  const rolled=a*(1-fz)+b*fz;
  const grit=.14*(sample(seed,x,z,9329)-.5);
  const threshold=curb?.34: courtyard?(id.overgrowth<.71?.34:.41):.52;
  const amount=Math.max(0,Math.min(1,(rolled*id.overgrowth+grit-threshold)*4.65));
  return amount*(t.surface==="asphalt"?.76:path?.70:1);
}

export function signaturePoint(plan:{hub:Point;blocks:Record<string,Point&{use:string}>},id:CityIdentity,clear:(p:Point)=>boolean){
  const pl=Object.values(plan.blocks).filter(p=>p.use!=="promenade").sort((a,b)=>
    Number(b.use==="plaza")-Number(a.use==="plaza")||
    Math.hypot(a.x-plan.hub.x,a.z-plan.hub.z)-Math.hypot(b.x-plan.hub.x,b.z-plan.hub.z));
  const side=id.salt%2===0?-1:1;
  for(const node of pl){
    const p={x:node.x+side*7.9,z:node.z-(node.use==="plaza"?8:15)};
    if(clear(p))return p;
  }
}
