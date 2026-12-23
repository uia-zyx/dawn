/** Deterministic gameplay-particle model; cosmetic and independent of simulation hit logic. */
export type EffectKind="dust"|"splash"|"spark"|"smoke"|"chip"|"leaf";
export const effectProfiles={
  dust:{life:[.65,1.35],size:[.20,.46],grow:2.1,gravity:-.48,drag:2.6,opacity:.43,stretch:.82,priority:0},
  splash:{life:[.30,.72],size:[.085,.17],grow:1.04,gravity:8.2,drag:1.2,opacity:.76,stretch:1.9,priority:2},
  spark:{life:[.12,.36],size:[.055,.11],grow:.72,gravity:6.5,drag:.85,opacity:.95,stretch:2.8,priority:3},
  smoke:{life:[1.15,2.4],size:[.29,.53],grow:3.3,gravity:-.22,drag:1.2,opacity:.39,stretch:1.16,priority:1},
  chip:{life:[.25,.78],size:[.061,.14],grow:.84,gravity:10.8,drag:1.25,opacity:.88,stretch:1.15,priority:2},
  leaf:{life:[.48,1.10],size:[.08,.16],grow:1.12,gravity:2.8,drag:1.9,opacity:.8,stretch:1.55,priority:0},
} as const;
export type SoftParticle={kind:EffectKind;x:number;y:number;z:number;vx:number;vy:number;vz:number;life:number;age:number;size:number;spin:number;angle:number;color:number;ground:number};
const clamp=(v:number,lo=0,hi=1)=>Math.max(lo,Math.min(hi,v));
const between=(a:readonly [number,number],r:number)=>a[0]+(a[1]-a[0])*clamp(r);
export function createEffect(kind:EffectKind,x:number,y:number,z:number,ground:number,color:number,energy:number,rolls:readonly number[]):SoftParticle{
 const p=effectProfiles[kind],e=clamp(energy,.05,4),dir=rolls[0]*Math.PI*2;
 const speed=(.22+rolls[1]*.78)*e;
 const lift=(kind==="dust"?.3:kind==="smoke"?.63:kind==="leaf"?.45:.6+rolls[2]*1.3)*Math.sqrt(e);
 return {kind,x,y,z,ground,color,vx:Math.cos(dir)*speed,vy:lift,vz:Math.sin(dir)*speed,
  life:between(p.life,rolls[3]),age:0,size:between(p.size,rolls[4])*Math.sqrt(e),
  spin:(rolls[5]-.5)*(kind==="smoke"?.6:4.8),angle:rolls[0]*Math.PI*2};
}
export function stepEffect(p:SoftParticle,dt:number,windX:number,windZ:number) {
 const q=effectProfiles[p.kind],step=clamp(dt,0,.1),drag=Math.exp(-q.drag*step);
 p.age+=step;
 const afloat=p.kind==="dust"||p.kind==="smoke"||p.kind==="leaf";
 const wx=afloat?clamp(windX,-3,3)*.35:0,wz=afloat?clamp(windZ,-3,3)*.35:0;
 p.vx=p.vx*drag+wx*(1-drag);p.vz=p.vz*drag+wz*(1-drag);
 p.vy=p.vy*drag-q.gravity*step;
 p.x+=p.vx*step;p.y+=p.vy*step;p.z+=p.vz*step;p.angle+=p.spin*step;
 if(p.y<p.ground+.025){
  p.y=p.ground+.025;
  if(p.kind==="splash"||p.kind==="spark")p.age=Math.max(p.age,p.life*.88);
  p.vy=Math.abs(p.vy)*.18;p.vx*=.45;p.vz*=.45;
 }
 return p.age<p.life;
}
export function effectAppearance(p:SoftParticle) {
 const q=effectProfiles[p.kind],t=clamp(p.age/p.life);
 const emerge=p.kind==="dust"||p.kind==="smoke"?Math.min(1,t*9):1;
 const fade=(1-t)*(1-t*.58);
 const width=p.size*(1+(q.grow-1)*t);
 return {width,height:width*q.stretch,alpha:clamp(q.opacity*emerge*fade)};
}
export function burstKind(color:number):EffectKind{
 // Existing cosmetic emitters pass semantic palette swatches. Keep geometry
 // damage and hit logic independent of effect classification.
 if(color===0x91b6bd||color===0xa4c6cf)return "splash";
 if(color===0xffcb50||color===0xf5a34d)return "spark";
 if(color===0x535550||color===0x414440)return "smoke";
 if([0x837e71,0xc0ad89,0x926448,0x493729,0x735c44].includes(color))return "dust";
 return "chip";
}
export function footEffect(place:string,wetness:number,running:boolean):{kind:EffectKind;color:number;count:number;energy:number}|null{
 if(place==="floor")return null;
 const n=running?3:2;
 if(place==="water")return {kind:"splash",color:0x9ec4d3,count:n+1,energy:.9};
 if(place==="mud"||wetness>.66)return {kind:"chip",color:0x806344,count:n,energy:.65};
 if(place==="grass")return {kind:"leaf",color:0x8b9b66,count:running?2:1,energy:.5};
 if(place==="snow")return {kind:"dust",color:0xd9e6ee,count:n,energy:.8};
 return {kind:"dust",color:place==="pavement"?0x9a968a:0xc2a47a,count:n,energy:running?1.15:.7};
}
export function admitEffect(kind:EffectKind,current:readonly EffectKind[],cap:number) {
 if(current.length<cap)return current.length;
 // Dense travel exhaust cannot starve visible impacts. Prefer older
 // low-priority particles; bounded search only when full.
 const priority=effectProfiles[kind].priority;
 return current.findIndex(k=>effectProfiles[k].priority<priority);
}
