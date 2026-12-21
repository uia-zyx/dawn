import { sample } from "./scenery";
export type Blade = {x:number;y:number;angle:number;length:number;width:number;bend:number;light:number};
export function grassBlades(seed:number, upright:boolean, wet:boolean):Blade[]{
  const rnd=(n:number,salt:number)=>sample(seed,n,salt,29);
  const patches=upright?9:39, stems=upright?7:9;
  return Array.from({length:patches*stems},(_,n)=>{
    const p=Math.floor(n/stems), a=p*2.399963+rnd(p,19)*.36;
    const d=upright?0:51*Math.sqrt((p+.3)/patches)*(1+.11*Math.cos(a*4));
    const x=upright?21+rnd(p,37)*85:64+Math.cos(a)*d;
    const y=upright?113+rnd(p,38)*7:64+Math.sin(a)*d;
    const length=upright?25+rnd(n,61)*72:(wet?10:7)+rnd(n,61)*(wet?15:13);
    return {x:x+(rnd(n,25)-.5)*(upright?15:13),y:y+(rnd(n,87)-.5)*(upright?6:13),
      length,angle:upright?0:a*.42+rnd(n,46)*Math.PI*2,
      width:upright?1.55+rnd(n,80)*2.1:1.17+rnd(n,80)*1.62,
      bend:upright?(rnd(n,27)-.5)*length*.68+(x-64)*.13:(rnd(n,27)-.5)*(wet?6:9),
      light:Math.round(175+rnd(p,98)*39+rnd(n,24)*21)};
  }).sort((a,b)=>a.y-b.y);
}
export function grassAtlasSlot(tile:number,seed:number,x:number,z:number){
  return (tile===4||tile===5)&&sample(seed,x,z,916)>.48?tile+2:tile;
}
