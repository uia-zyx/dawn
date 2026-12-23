import {tireSupports} from "./suspension";
type VehicleMotion={x:number;z:number;angle:number;speed:number;wheelsLost?:number};
type Contact={road:number;surface?:string;water:number;inside:boolean};
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
export function sealedWheelSurface(ground:Pick<Contact,"road"|"surface">){
 return ground.surface?ground.surface!=="park":ground.road<3.65;
}
/** Cosmetic spray at real, intact trailing tire contacts. The call site is
 * distance-throttled (1.6 m of actual travel); it does not affect traction,
 * tire tracks, mud, damage, or wheel count. */
export function wetRoadSprays(car:VehicleMotion,wetness:number,contactAt:(x:number,z:number)=>Contact){
 const speed=Math.abs(car.speed),waterFilm=clamp((wetness-.4)/.6);
 if(speed<1.5||waterFilm<=0)return [];
 const direction=Math.sign(car.speed),s=Math.sin(car.angle),c=Math.cos(car.angle);
 const result:{slot:number;x:number;z:number;count:number;energy:number;biasX:number;biasZ:number}[]=[];
 for(let slot=0;slot<tireSupports.length;slot++){
  const [side,axle]=tireSupports[slot];
  if(axle*direction>=0||((car.wheelsLost??0)&(1<<slot)))continue;
  const x=car.x+side*c+axle*s,z=car.z-side*s+axle*c,ground=contactAt(x,z);
  if(!sealedWheelSurface(ground)||ground.inside||ground.water>.035)continue;
  const strength=clamp((speed-1.5)/8);
  const wake=(.34+1.50*strength)*waterFilm,sideways=(.24+.78*strength)*waterFilm;
  result.push({slot,x,z,count:waterFilm>.45&&speed>=4?2:1,energy:.40+1.6*strength*waterFilm,
   biasX:-s*direction*wake+c*side*sideways,biasZ:-c*direction*wake-s*side*sideways});
 }
 return result;
}
/** Preserve the old fast-wheel dust condition, except rain-saturated
 * pavement cannot produce a dry dust cloud. Random cadence stays at caller. */
export function fastWheelDust(water:number,depth:number,speed:number,wetness:number,groundAt?:()=>Pick<Contact,"road"|"surface">){
 if(water>.04||depth>=.25||Math.abs(speed)<=8)return false;
 return wetness<.4||!groundAt||!sealedWheelSurface(groundAt());
}
