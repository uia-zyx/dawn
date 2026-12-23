export type GraphicsPreset="auto"|"low"|"medium"|"high";
export type ResolvedQuality="low"|"medium"|"high";
export const graphicsLabels:Record<GraphicsPreset,string>={auto:"Авто",low:"Низкое",medium:"Среднее",high:"Высокое"};
const presets={
 low:{lowDetail:true,shadowSize:768,start:.55,min:.48,max:.78},
 medium:{lowDetail:false,shadowSize:1024,start:.80,min:.55,max:.88},
 high:{lowDetail:false,shadowSize:2048,start:1,min:.68,max:1},
} as const;
export function parseGraphicsPreset(value:string|null|undefined):GraphicsPreset{
 return value==="low"||value==="medium"||value==="high"?value:"auto";
}
export function graphicsProfile(preset:GraphicsPreset,software:boolean,mobile=false){
 const active:ResolvedQuality=preset==="auto"?(software||mobile?"low":"medium"):preset;
 return {...presets[active],active};
}
export function nextResolution(current:number,seconds:number,profile:{min:number;max:number}){
 return Math.max(profile.min,Math.min(profile.max,current+(seconds>.065?-.14:seconds>.034?-.07:seconds<.0165?.035:0)));
}
export function frameSummary(samples:readonly number[]){
 if(!samples.length)return {fps:0,meanMs:0,p95Ms:0,frames:0};
 const mean=samples.reduce((n,t)=>n+t,0)/samples.length;
 const sorted=samples.slice().sort((a,b)=>a-b);
 return {fps:mean>0?1/mean:0,meanMs:mean*1000,p95Ms:sorted[Math.ceil(samples.length*.95)-1]*1000,frames:samples.length};
}
