import type { BuildingFace } from "./urbanArchitecture";
import type { Infill } from "./urbanInfill";
import { blendTone } from "./urbanDecay";

export function drawInfill(plot:Infill,body:BuildingFace,ruin:boolean,lod:boolean,warm:boolean){
  const {w,d,front,roll,kind,height}=plot;
  const wall=ruin?blendTone(plot.color,0x645849,.31):plot.color;
  const rim=ruin?0x83745e:0xbdb29c;
  const roof=ruin?blendTone(plot.roof,0x424336,.24):plot.roof;
  const pane=warm&&!ruin?0xc19767:ruin?0x414f4b:0x5b797c;
  const eaves=height-.095;
  const upper=height-2.67;
  const z=front*d*.5;
  if(upper>.37){
    body(0,2.67+upper*.5,0,w,upper,d,wall);
    const count=Math.floor(w/2.42);
    for(let i=0;i<count;i++){
      const n=(i+.5-count/2)*(w/count);
      const u=ruin&&(i%4===0||roll>.73&&i%2===0);
      body(n,Math.min(eaves-.45,3.54),z+front*.035,1.42,.79,.07,u?0x2e3332:pane);
      if(lod){
        body(n,Math.min(eaves-.38,3.78),z+front*.09,1.3,.16,.045,u?0x705a48:0x98a9a0);
        body(n,Math.min(eaves-.53,3.21),z+front*.12,1.62,.12,.17,rim);
      }
    }
    if(lod)for(const side of [-1,1])for(const a of [-1,1])
      body(side*(w*.5+.04),Math.min(eaves-.51,3.61),a*d*.27,.062,.76,1.37,pane);
  }
  body(0,eaves,0,w+.33,.26,d+.33,roof);
  if(kind==="rowhouse"){
    for(let i=0;i<5;i++){
      const b=d+.47-i*.70;
      if(b>.05)body(0,height+.17+i*.24,0,w+.36,.28,b,i%2?roof:blendTone(roof,0xa07d63,.16));
    }
    body(0,height+1.23,0,w+.41,.18,.51,rim);
  } else {
    for(const a of [-1,1]){
      body(a*(w*.5-.025),height+.18,0,.24,.31,d+.4,rim);
      body(0,height+.18,a*(d*.5-.025),w+.4,.31,.24,rim);
    }
    if(lod)for(let a=-w*.34;a<w*.43;a+=1.36)
      body(a,height+.056,0,.043,.025,d-.33,blendTone(roof,0xb7aa8d,.25));
  }

  if(kind==="shop"||kind==="civic"){
    // Proper geometric shopfront: canopy trim, display strip and sign.
    const tint=ruin?blendTone(plot.color,0x5c5142,.40):blendTone(plot.color,0x4b7f85,.55);
    body(0,2.43,z+front*.52,w*.76,.16,1.1,tint);
    body(0,2.37,z+front*1.04,w*.78,.21,.10,tint);
    if(lod){
      body(-w*.26,2.77,z+front*.051,w*.38,.41,.13,tint);
      for(let j=0;j<4;j++)body(-w*.40+j*.36,2.79,z+front*.13,.26,.073,.067,
        ruin&&j===2?0x7d7462:0xc9c6a9);
      body(-w*.32,1.47,z+front*.073,1.92,.37,.11,pane);
    }
  }else if(kind==="workshop"||kind==="garage"){
    body(0,2.54,z+front*.37,Math.min(w*.81,7.40),.17,.82,rim);
    if(lod)for(const side of [-1,1]){
      body(side*w*.31,2.33,z+front*.054,.31,.18,.09,0xb29160);
      body(side*w*.38,1.43,z+front*.067,.91,.17,.10,0x626963);
    }
  }
  if(!lod)return;
  const u=w*(roll>.5?.27:-.29),v=-front*d*.18;
  if(kind==="rowhouse"){
    body(u,height+1.28,v,.72,.95,.73,ruin?0x69574e:0x9b7967);
    body(u,height+1.77,v,.91,.13,.92,rim);
  }else {
    body(u,height+.42,v,1.34,.68,1.02,0x7c8277);
    body(u,height+.80,v,1.48,.13,1.15,rim);
    for(let i=-1;i<=1;i++)body(u+i*.31,height+.881,v,.089,.044,.83,0x4d5650);
    if(roll>.56){
      body(-u,height+.52,-v,.73,.85,.66,ruin?0x666256:0x929185);
      body(-u,height+.95,-v,.85,.12,.79,rim);
    }
  }
}
