import {valleyLight,sunlightDirection} from "./valleyLight";
type RGB=readonly [number,number,number];
const unit=(v:number)=>Math.max(0,Math.min(1,v));
const blend=(a:RGB,b:RGB,t:number):RGB=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
export function skyRadianceProfile(hour:number,cloud:number){
 const {sun,sunset,sunrise,warmth,dark}=valleyLight(hour,unit(cloud));
 const sky=blend(blend([.19,.34,.57],[.11,.20,.43],warmth),[.032,.052,.11],dark);
 const horizon=blend(blend(blend([.47,.56,.63],[.92,.34,.12],sunset),[.87,.53,.35],sunrise),[.042,.065,.115],dark);
 const ground=blend(blend(blend([.115,.107,.079],[.27,.13,.06],sunset),[.22,.15,.09],sunrise),[.025,.027,.035],dark);
 const overcast=blend([.34,.38,.43],[.075,.095,.15],dark);
 const ray=sunlightDirection(hour);
 return {ray,cloud:unit(cloud),sky:blend(sky,overcast,unit(cloud)*.68),horizon:blend(horizon,overcast,unit(cloud)*.74),
  ground:blend(ground,overcast,unit(cloud)*.13),sun,warmth,dark};
}
export function skySample(x:number,y:number,z:number,profile:ReturnType<typeof skyRadianceProfile>):RGB{
 const distance=Math.hypot(x,y,z)||1,up=y/distance;
 // Analytic sky-to-horizon and ground bounce; never draw a panoramic backdrop.
 const base=up>0?blend(profile.horizon,profile.sky,Math.pow(up,.58)):
  blend(profile.horizon,profile.ground,Math.pow(-up,.31));
 // Broad directional horizon lobe reflected by smooth glass and wet metal.
 // The actual sun disc remains a directional light, not double counted.
 const alignment=Math.max(0,(-profile.ray.x*x-profile.ray.y*y-profile.ray.z*z)/distance);
 const glow=up>-.2?Math.pow(alignment,7)*(1-profile.cloud)*(.06+.32*profile.warmth)*(1-profile.dark):0;
 return [unit(base[0]+glow),unit(base[1]+glow*.62),unit(base[2]+glow*.30)];
}
export function skyFaces(size:number,hour:number,cloud:number){
 const profile=skyRadianceProfile(hour,cloud);
 const faces=[...Array(6)].map(()=>new Uint8Array(size*size*4));
 const vectors=[
  (u:number,v:number)=>[1,-v,-u],(u:number,v:number)=>[-1,-v,u],
  (u:number,v:number)=>[u,1,v],(u:number,v:number)=>[u,-1,-v],
  (u:number,v:number)=>[u,-v,1],(u:number,v:number)=>[-u,-v,-1],
 ];
 for(let k=0;k<6;k++)for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const [a,b,c]=vectors[k]((x+.5)/size*2-1,(y+.5)/size*2-1);
  const rgb=skySample(a,b,c,profile),n=(y*size+x)*4;
  for(let i=0;i<3;i++)faces[k][n+i]=Math.round(unit(rgb[i])*255);
  faces[k][n+3]=255;
 }
 return faces;
}
