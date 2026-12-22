import { sample } from "./scenery";
import type { Point } from "./types";
import { plantTile, type Card } from "./plantDesign";

export const leafBudget={ airborne:52, airborneLow:26, ground:176, groundLow:88 } as const;
export type LeafSeason="green"|"turning"|"autumn";
export type LeafSource=Point & { y:number; height:number; radius:number; season:LeafSeason; key:number };
type Wind=Point & { rain:number; storm:number };
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const cubic=(t:number)=>t*t*(3-2*t);
const greens=[0xb4bd6f,0x899f52,0xa0ae63,0x95ac66,0xb5a353];
const turning=[0xe9c069,0xc0ad57,0xdd8a49,0xaab45f,0xc99857];
const autumn=[0xecc476,0xe29d55,0xd97544,0xd6aa61,0xb8754a];

function climate(seed:number,x:number,z:number){
  const u=x/960,v=z/960,i=Math.floor(u),j=Math.floor(v);
  return mix(
    mix(sample(seed,i,j,872),sample(seed,i+1,j,872),cubic(u-i)),
    mix(sample(seed,i,j+1,872),sample(seed,i+1,j+1,872),cubic(u-i)),cubic(v-j),
  );
}
export function leafSeason(seed:number,x:number,z:number,wet:boolean):LeafSeason {
  const turn=climate(seed,x,z)*.56+sample(seed,x,z,864)*.44;
  return turn>(wet?.61:.58)?"autumn":turn>(wet?.36:.32)?"turning":"green";
}
const pick=(season:LeafSeason,roll:number)=>{
  const palette=season==="green"?greens:season==="autumn"?autumn:turning;
  return palette[Math.floor(roll*palette.length)];
};
export function leafWind(t:number,rain:number,storm:number):Wind {
  const heading=.65+Math.sin(t*.037)*.94;
  const gust=.50+Math.sin(t*.78)*.19+Math.sin(t*.37+1.4)*.21;
  const speed=.32+gust*.75+rain*.34+storm*1.28;
  return {x:Math.cos(heading)*speed,z:Math.sin(heading)*speed,rain,storm};
}
export function leafSource(seed:number,x:number,z:number,y:number,height:number,radius:number,wet:boolean):LeafSource {
  return {x,z,y,height,radius,season:leafSeason(seed,x,z,wet),
    key:Math.floor(sample(seed,x,z,871)*0xffffffff)};
}
export type AirLeaf=Point & { y:number; width:number; height:number; rotation:number; tilt:number; tint:number; life:number };
export function airborneLeaf(source:LeafSource,slot:number,seconds:number,wind:Wind):AirLeaf|undefined {
  const r=(lane:number)=>(sample(source.key,slot,lane,73));
  // Weather changes speed and extra releases, never shifts the time phase
  // of leaves already in flight (even after a long, saved play session).
  const cadence=(source.season==="green"?9.6:source.season==="turning"?7.2:5.7)*(slot===0?1:1.55);
  const local=seconds+cadence*r(0);
  const wave=Math.floor(local/cadence);
  const at=local-wave*cadence;
  const lifetime=(4.1+r(2)*2.1)/(1+wind.rain*.22+wind.storm*.17);
  if(at>lifetime||wave<0)return;
  const t=at/lifetime;
  const roll=(lane:number)=>sample(source.key,wave,slot,lane);
  const a=roll(2)*Math.PI*2;
  const release=source.radius*(.32+roll(3)*.65);
  const flutter=Math.sin(at*(5+r(7)*4)+r(1)*23);
  const drift=at*(.30+roll(4)*.44);
  const y=source.y+source.height*(.65+roll(7)*.29)*(1-t**1.18)+.08+flutter*.14*Math.sin(Math.PI*t);
  const width=.24+roll(6)*.25;
  return {
    x:source.x+Math.cos(a)*release+wind.x*drift+flutter*.29*t,
    z:source.z+Math.sin(a)*release+wind.z*drift+Math.cos(at*3.1+a)*.34*t,
    y,width,height:width*(.72+roll(9)*.26),
    rotation:a+at*(1.3+r(4)*1.6)+flutter*.40,tilt:.48+flutter*.86,
    tint:pick(source.season,roll(5)),life:t,
  };
}
export function groundLeaves(source:LeafSource,low:boolean): Omit<Card,"y">[] {
  const leaves=low?8:15;
  const density=source.season==="green"?.56:source.season==="turning"?.79:1;
  return Array.from({length:Math.round(leaves*density)},(_,i)=>{
    const random=(n:number)=>sample(source.key,i,n,6149);
    const dir=i*2.399963+(random(40)-.5)*.8;
    const range=.32+source.radius*Math.sqrt(random(2))*(1.18+random(1)*.70);
    const patch=i%5===0;
    const width=patch?.69+random(3)*.84:.18+random(3)*.24;
    return {x:source.x+Math.cos(dir)*range+.6,z:source.z+Math.sin(dir)*range+.37,
      width,height:width*(.61+random(4)*.44),rotation:random(5)*6.283,
      tilt:patch?.036:.035+random(7)*.12,tint:pick(source.season,random(6)),
      tile:patch?plantTile.litter:plantTile.looseLeaf};
  });
}
