import {qualityProfiles} from "./qualityProfiles";
export type Footprint = {x:number;z:number;rx:number;rz:number;falloff:number;strength:number;rect?:boolean};
const clamp=(x:number)=>Math.max(0,Math.min(1,x));
const smooth=(x:number)=>{const a=clamp(x);return a*a*(3-2*a);};
// The field represents diffuse contact attenuation, and separate directional
// canopy attenuation. It is not a second shadow-map render.
export function stampContact(field:Float32Array,size:number,span:number,ox:number,oz:number,p:Footprint) {
  const scale=size/span,step=span/size;
  const x0=Math.max(0,Math.floor((p.x-p.rx-p.falloff-ox)*scale)),
    x1=Math.min(size-1,Math.ceil((p.x+p.rx+p.falloff-ox)*scale)),
    z0=Math.max(0,Math.floor((p.z-p.rz-p.falloff-oz)*scale)),
    z1=Math.min(size-1,Math.ceil((p.z+p.rz+p.falloff-oz)*scale));
  for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){
    const dx=Math.abs(ox+(x+.5)*step-p.x),dz=Math.abs(oz+(z+.5)*step-p.z);
    const dist=p.rect?Math.hypot(Math.max(0,dx-p.rx),Math.max(0,dz-p.rz)):
      Math.max(0,Math.hypot(dx/p.rx,dz/p.rz)-1)*Math.min(p.rx,p.rz);
    const opacity=clamp(p.strength)*(1-smooth(dist/Math.max(.01,p.falloff)));
    const i=z*size+x;
    field[i]=Math.min(.91,1-(1-field[i])*(1-opacity));
  }
}
export function canopyProjection(x:number,z:number,height:number,radius:number,dir:{x:number;y:number;z:number},strength:number):Footprint[]{
  const reach=height*.68/Math.max(.27,-dir.y);
  const ax=x+dir.x*reach,az=z+dir.z*reach;
  // Three irregular lobes produce a soft crown-shaped footprint rather than
  // a black circle or the shadow of a single bare rectangular trunk.
  return [
    {x:ax,z:az,rx:radius*.89,rz:radius*.80,falloff:radius*.72,strength:strength*.86},
    {x:ax+radius*.43,z:az-radius*.38,rx:radius*.58,rz:radius*.54,falloff:radius*.5,strength:strength*.45},
    {x:ax-radius*.43,z:az+radius*.33,rx:radius*.61,rz:radius*.56,falloff:radius*.45,strength:strength*.47},
  ];
}

/** The two shader attenuation terms at ground level, averaged over RGB. */
export function contactLightLevel(contact:number,crown:number,profile=qualityProfiles.contact){
  return 1-contact*profile.ambient*.3466667-crown*profile.canopy*.3733333;
}
