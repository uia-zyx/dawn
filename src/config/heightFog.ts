import {valleyLight} from "./valleyLight";
const clamp=(v:number,a=0,b=1)=>Math.max(a,Math.min(b,v));
const smooth=(x:number)=>{const t=clamp(x);return t*t*(3-2*t);};
export const mistGridSize=64,mistGridSpacing=2.5,mistGridSnap=8;
export const mistGridSpan=mistGridSize*mistGridSpacing;
export function shoreMistMask(signedShore:number){return 1-smooth((signedShore-1)/22);}

/** The clear-air mist peaks around dawn and dusk, not across the whole day.
 * Weather contributes its own wider low layer; the wet coastal bank is
 * always gated by the real water proximity field. Units are inverse metres. */
export function heightFogProfile(hour:number,fogDensity:number,humidity:number,storm:number,cinematic=false){
  const twilight=clamp(Math.exp(-(((hour-6.75)/1.95)**2))+Math.exp(-(((hour-18.45)/1.85)**2)));
  const weather=smooth((fogDensity-.004)/.019);
  const wet=clamp(humidity),wind=clamp(storm);
  const light=valleyLight(hour,wind);
  return {
    lowDensity:(.004+.021*weather+(.008+(cinematic?.014:0))*twilight)*(1-.18*wind),
    coastDensity:(.004+.132*twilight+.027*wet+.019*weather)*(1-.28*wind)*(1-.40*weather),
    scale:3.2+weather*1.7+(cinematic?twilight*1.5:0),
    warmth:light.warmth,daylight:clamp(light.sun*1.5+light.warmth*.58),
  };
}
/** Mean density (unit amplitude) of exp(-max(y-base,0)/scale) along a
 * segment. Integrate analytically, including a constant-density portion
 * below the layer base. No step count, no ray-march or depth buffer pass. */
export function heightFogIntegral(y0:number,y1:number,base:number,scale:number){
  const lo=Math.min(y0,y1),hi=Math.max(y0,y1),dy=hi-lo,h=Math.max(.1,scale);
  if(dy<.01)return Math.exp(-Math.max((lo+hi)*.5-base,0)/h);
  const below=Math.max(0,Math.min(hi,base)-lo);
  const above=Math.max(0,hi-Math.max(lo,base));
  const tail=Math.exp(-Math.max(0,lo-base)/h);
  return clamp((below+tail*h*(1-Math.exp(-above/h)))/dy);
}
export function localFogTransmission(y:number,depth:number,up:number,base:number,wetBank:number,
  profile:Pick<ReturnType<typeof heightFogProfile>,"lowDensity"|"coastDensity"|"scale">,variation=1){
  const d=clamp(depth,0,180),end=y+d*clamp(up,0,1);
  const general=profile.lowDensity*heightFogIntegral(y,end,base,profile.scale);
  // Coast mist is anchored to actual water level rather than the player
  // altitude, so a nearby roof or mountain stays above a shallow bank.
  const coast=profile.coastDensity*clamp(wetBank)*heightFogIntegral(y,end,-.08,profile.scale*.90);
  return Math.exp(-Math.min(6,d*Math.max(0,general+coast*clamp(variation,.65,1.25))));
}

/** Recenter a small shore-distance atlas only every 20 m. Reuse overlapped
 * cells when moving; on teleport or seed change rebuild the entire tile.
 * Two preallocated RGBA arrays: at most 16 KiB re-upload on a new grid. */
export class MistGrid {
  private front=new Uint8Array(mistGridSize*mistGridSize*4);
  private back=new Uint8Array(this.front.length);
  private gx=Infinity;
  private gz=Infinity;
  private seed="";
  get data(){return this.front;}
  get originX(){return this.gx*mistGridSpacing;}
  get originZ(){return this.gz*mistGridSpacing;}
  update(x:number,z:number,seed:string,shore:(x:number,z:number)=>number){
    const s=mistGridSize,sp=mistGridSpacing;
    const gx=Math.floor(x/(sp*mistGridSnap))*mistGridSnap-s/2;
    const gz=Math.floor(z/(sp*mistGridSnap))*mistGridSnap-s/2;
    if(gx===this.gx&&gz===this.gz&&seed===this.seed)return 0;
    const dx=gx-this.gx,dz=gz-this.gz,reuse=seed===this.seed;
    let sampled=0;
    for(let j=0;j<s;j++)for(let i=0;i<s;i++){
      const p=(j*s+i)*4,a=i+dx,b=j+dz;
      if(reuse&&a>=0&&a<s&&b>=0&&b<s){
        const q=(b*s+a)*4;
        this.back[p]=this.front[q];
      }else{
        this.back[p]=Math.round(shoreMistMask(shore((gx+i+.5)*sp,(gz+j+.5)*sp))*255);
        sampled++;
      }
      this.back[p+1]=this.back[p+2]=0;this.back[p+3]=255;
    }
    const old=this.front;this.front=this.back;this.back=old;this.gx=gx;this.gz=gz;this.seed=seed;
    return sampled;
  }
}

/** High preset single-scatter approximation, suppressed in darkness/storm. */
export function shaftStrength(hour:number,cloud:number,rain:number,snow:number,enabled:boolean){
  if(!enabled)return 0;
  const light=valleyLight(hour,cloud);
  const dawn=clamp((hour-5.8)/.85),dusk=clamp((19.2-hour)/1.05);
  return clamp(light.warmth*.95+light.sun*.20)*dawn*dusk*
    (1-clamp(Math.max(cloud,rain*.9,snow*.75))*.94);
}
export function shaftGroundSample(worldX:number,worldZ:number,above:number,dir:{x:number;y:number;z:number}){
  const height=Math.max(0,Math.min(10,above)),inv=1/Math.max(.22,-dir.y);
  return {x:worldX+dir.x*height*inv,z:worldZ+dir.z*height*inv};
}
